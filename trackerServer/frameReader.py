"""Split a TCP byte stream into protocol frames.

The device's length byte cannot be trusted and 0D0A can appear inside time fields,
so a frame boundary is accepted only when a candidate payload length puts 0D0A
exactly where the frame should end. Candidates come from, in order: the layout
implied by the opcode (WiFi/LBS frames are computed from their counts), fixed
lengths known for that opcode, then the length byte read both ways the firmware
uses it. A scan for 0D0A is the last resort for unknown opcodes.
"""
from __future__ import annotations

import logging

from .protocolCodec import FRAME_END, FRAME_START, Frame, WIFI_LBS_OPCODES, WIFI_LBS_OPCODES_4G, Opcode

logger = logging.getLogger(__name__)

HEADER_SIZE = 4  # 78 78 length opcode
MAX_BUFFERED_BYTES = 4096

KNOWN_PAYLOAD_LENGTHS: dict[int, tuple[int, ...]] = {
    Opcode.LOGIN: (9,),
    Opcode.HEARTBEAT: (0,),
    Opcode.GPS_ONLINE: (18, 21),
    Opcode.GPS_OFFLINE: (18, 21),
    Opcode.STATUS: (4, 5, 8, 9, 10, 13, 21),
    Opcode.SOS_NUMBER: (1,),
    Opcode.SLEEP: (0,),
    Opcode.FACTORY_RESET: (0,),
    Opcode.TIME_SYNC: (0,),
    Opcode.DAILY_STEPS: (7, 2),
    Opcode.WEAR_STATE: (1,),
    Opcode.SETTINGS_SYNC: (0,),
    Opcode.WHITELIST_SYNC: (0,),
    Opcode.PASSWORD_RECOVERY: (1,),
    Opcode.MANUAL_LOCATE: (1,),
    Opcode.CHARGING_COMPLETE: (0,),
    Opcode.CHARGER_CONNECTED: (0,),
    Opcode.CHARGER_DISCONNECTED: (0,),
    Opcode.OVERSPEED: (1,),
    Opcode.VIBRATION_ALARM: (0,),
    Opcode.REPORT_INTERVAL_FROM_SMS: (2,),
    Opcode.SOS_ALARM: (0,),
    Opcode.ICCID: (20,),
}


class FrameReader:
    def __init__(self) -> None:
        self.buffer = bytearray()

    def feed(self, data: bytes) -> list[Frame]:
        self.buffer.extend(data)
        frames: list[Frame] = []
        while True:
            frame, consumed = splitOneFrame(bytes(self.buffer))
            if consumed == 0:
                break
            del self.buffer[:consumed]
            if frame is not None:
                frames.append(frame)
        if len(self.buffer) > MAX_BUFFERED_BYTES:
            logger.warning("discarding %d unparseable bytes: %s", len(self.buffer), self.buffer[:64].hex())
            self.buffer.clear()
        return frames


def splitOneFrame(buffer: bytes) -> tuple[Frame | None, int]:
    """Return (frame, bytesConsumed). (None, 0) means wait for more data; (None, n) means n garbage bytes skipped."""
    if len(buffer) < HEADER_SIZE:
        return None, 0
    if buffer[0:2] != FRAME_START:
        return None, resyncSkipLength(buffer)

    lengthByte = buffer[2]
    opcode = buffer[3]
    isKnownOpcode = opcode in KNOWN_PAYLOAD_LENGTHS or opcode in WIFI_LBS_OPCODES
    needMoreData = False

    for payloadLength in candidatePayloadLengths(buffer, opcode, lengthByte):
        if payloadLength is None:
            return None, 0  # the layout cannot be computed yet; guessing here would cut the frame
        frameEnd = HEADER_SIZE + payloadLength + len(FRAME_END)
        if frameEnd > len(buffer):
            needMoreData = True
            continue
        if buffer[frameEnd - 2:frameEnd] != FRAME_END:
            continue
        # A terminator alone is not proof: the next frame's own 0D0A can sit at a candidate offset.
        # Accept only when the buffer ends here or the next frame starts here.
        if frameEnd == len(buffer) or buffer[frameEnd:frameEnd + 2] == FRAME_START:
            payload = buffer[HEADER_SIZE:HEADER_SIZE + payloadLength]
            return Frame(opcode=opcode, lengthByte=lengthByte, payload=payload, raw=buffer[:frameEnd]), frameEnd
        if frameEnd + 1 == len(buffer) and buffer[frameEnd] == FRAME_START[0]:
            needMoreData = True  # half a start marker; the next read decides

    if not isKnownOpcode:
        return frameUnknownOpcodeByTerminator(buffer, opcode, lengthByte, needMoreData)

    if needMoreData:
        return None, 0

    # Known opcode, every candidate fits in the buffer, none ends with 0D0A: corrupt. Skip to the next start marker.
    nextStart = buffer.find(FRAME_START, 2)
    skipped = nextStart if nextStart != -1 else len(buffer)
    logger.warning("corrupt frame for opcode 0x%02x, skipping %d bytes: %s", opcode, skipped, buffer[:skipped][:32].hex())
    return None, skipped


def resyncSkipLength(buffer: bytes) -> int:
    """Bytes to drop before the next start marker. A trailing 0x78 is kept: it may be half a marker."""
    nextStart = buffer.find(FRAME_START, 1)
    if nextStart != -1:
        skipped = nextStart
    elif buffer.endswith(FRAME_START[:1]):
        skipped = len(buffer) - 1
    else:
        skipped = len(buffer)
    logger.warning("resyncing, skipped %d bytes: %s", skipped, buffer[:skipped][:32].hex())
    return skipped


def frameUnknownOpcodeByTerminator(buffer: bytes, opcode: int, lengthByte: int, lengthCandidatesPending: bool) -> tuple[Frame | None, int]:
    """No layout and the length byte did not fit. Take a terminator only when it is clearly the end:
    either the next frame's start marker follows it, or every length-byte guess has already been ruled out."""
    searchFrom = HEADER_SIZE
    while True:
        terminator = buffer.find(FRAME_END, searchFrom)
        if terminator == -1:
            return None, 0
        frameEnd = terminator + len(FRAME_END)
        followedByStartMarker = buffer[frameEnd:frameEnd + 2] == FRAME_START
        isBufferEnd = frameEnd == len(buffer)
        if followedByStartMarker or (isBufferEnd and not lengthCandidatesPending):
            logger.debug("opcode 0x%02x framed by terminator scan", opcode)
            payload = buffer[HEADER_SIZE:terminator]
            return Frame(opcode=opcode, lengthByte=lengthByte, payload=payload, raw=buffer[:frameEnd]), frameEnd
        if isBufferEnd:
            return None, 0
        searchFrom = terminator + 1


def candidatePayloadLengths(buffer: bytes, opcode: int, lengthByte: int) -> list[int | None]:
    """Ordered candidates. None means the layout needs more bytes before it can be computed."""
    if opcode in WIFI_LBS_OPCODES:
        # The length byte is the access-point count here, so length-derived guesses would be wrong.
        return wifiLbsPayloadLengths(buffer, opcode, lengthByte)
    candidates: list[int | None] = list(KNOWN_PAYLOAD_LENGTHS.get(opcode, ()))
    for derived in (lengthByte - 1, lengthByte, lengthByte - 2, lengthByte + 1):
        if derived >= 0:
            candidates.append(derived)
    unique: list[int | None] = []
    for candidate in candidates:
        if candidate not in unique:
            unique.append(candidate)
    return unique


def wifiLbsPayloadLengths(buffer: bytes, opcode: int, accessPointCount: int) -> list[int | None]:
    cellSize = 9 if opcode in WIFI_LBS_OPCODES_4G else 5
    cellCountOffset = HEADER_SIZE + 6 + accessPointCount * 7
    if cellCountOffset >= len(buffer):
        return [None]
    cellCount = buffer[cellCountOffset]
    base = 6 + accessPointCount * 7 + 1
    if cellCount > 0:
        base += 3 + cellCount * cellSize
    return [base + 1, base]  # with alarm byte (current firmware) first, then without
