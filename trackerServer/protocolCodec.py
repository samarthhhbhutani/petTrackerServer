"""Encode and decode frames of the 365GPS "7878" tracker protocol.

Every frame is: 78 78 | length byte | opcode | payload | 0D 0A.
The length byte is unreliable (it is sometimes the payload length, sometimes
payload + 1, and for WiFi/LBS packets it is the access-point count), so this
module never trusts it for framing. See frameReader.py for how frames are split.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime, timezone

FRAME_START = b"\x78\x78"
FRAME_END = b"\x0d\x0a"


class Opcode:
    LOGIN = 0x01
    MONITOR_CALL_MODE = 0x05
    HEARTBEAT = 0x08
    GPS_ONLINE = 0x10
    GPS_OFFLINE = 0x11
    STATUS = 0x13
    SLEEP = 0x14
    FACTORY_RESET = 0x15
    WIFI_LBS_OFFLINE_2G = 0x17
    WIFI_LBS_4G = 0x18
    WIFI_LBS_OFFLINE_4G = 0x19
    WIFI_LBS_4G_SPECIAL = 0x1A
    WIFI_LBS_OFFLINE_4G_SPECIAL = 0x1B
    TIME_SYNC = 0x30
    DISABLE_LBS = 0x33
    POWER_SCHEDULE = 0x34
    SOS_NUMBER = 0x41
    GPS_OFF_WINDOW = 0x46
    LOGIN_REJECTED = 0x44
    RESTART = 0x48
    FIND_DEVICE = 0x49
    DAILY_STEPS = 0x54
    WEAR_STATE = 0x56
    SETTINGS_SYNC = 0x57
    WHITELIST_SYNC = 0x58
    LED_SWITCH = 0x61
    SERVER_ADDRESS = 0x66
    PASSWORD_RECOVERY = 0x67
    WIFI_LBS_2G = 0x69
    MANUAL_LOCATE = 0x80
    CHARGING_COMPLETE = 0x81
    CHARGER_CONNECTED = 0x82
    CHARGER_DISCONNECTED = 0x83
    OVERSPEED = 0x86
    VIBRATION_ALARM_ON = 0x92
    VIBRATION_ALARM_OFF = 0x93
    VIBRATION_ALARM = 0x94
    SET_REPORT_INTERVAL = 0x97
    REPORT_INTERVAL_FROM_SMS = 0x98
    SOS_ALARM = 0x99
    ICCID = 0xB3
    FIRMWARE_STRING = 0xFC  # seen on QC01 firmware, not in the protocol document


WIFI_LBS_OPCODES_2G = frozenset({Opcode.WIFI_LBS_OFFLINE_2G, Opcode.WIFI_LBS_2G})
WIFI_LBS_OPCODES_4G = frozenset({
    Opcode.WIFI_LBS_4G,
    Opcode.WIFI_LBS_OFFLINE_4G,
    Opcode.WIFI_LBS_4G_SPECIAL,
    Opcode.WIFI_LBS_OFFLINE_4G_SPECIAL,
})
WIFI_LBS_OPCODES = WIFI_LBS_OPCODES_2G | WIFI_LBS_OPCODES_4G
GPS_OPCODES = frozenset({Opcode.GPS_ONLINE, Opcode.GPS_OFFLINE})

ALARM_FLAG_NAMES = {
    0x01: "vibration",
    0x02: "speeding",
    0x04: "wifiAttendanceArrived",
    0x08: "wifiAttendanceLeft",
    0x10: "lowBattery",
}

NO_UPLOAD_REASONS = {
    0x01: "timeIncorrect",
    0x02: "tooFewCells",
    0x03: "tooFewWifiAccessPoints",
    0x04: "lbsRepeatedMoreThanThreeTimes",
    0x05: "sameLbsAndWifiAsBefore",
    0x06: "lbsUploadProhibitedAndNoWifi",
    0x07: "gpsMovedLessThan50Meters",
}


class ProtocolError(ValueError):
    pass


@dataclass(frozen=True)
class Frame:
    opcode: int
    lengthByte: int
    payload: bytes
    raw: bytes

    @property
    def hex(self) -> str:
        return self.raw.hex()


def buildFrame(opcode: int, payload: bytes = b"", lengthByte: int | None = None) -> bytes:
    """Build a frame. The default length byte is payload + opcode, the document's stated rule."""
    if lengthByte is None:
        lengthByte = len(payload) + 1
    return FRAME_START + bytes([lengthByte & 0xFF, opcode & 0xFF]) + payload + FRAME_END


# --------------------------------------------------------------------------- decoded packets


@dataclass(frozen=True)
class LoginPacket:
    imei: str
    softwareVersion: int


@dataclass(frozen=True)
class GpsPacket:
    recordedAt: datetime | None
    rawTime: bytes
    satellites: int
    latitude: float
    longitude: float
    speedKmh: int
    headingDegrees: int
    hasFix: bool
    altitudeMeters: int | None
    alarmFlags: int | None

    @property
    def alarms(self) -> list[str]:
        return decodeAlarmFlags(self.alarmFlags)


@dataclass(frozen=True)
class WifiAccessPoint:
    bssid: str
    rssi: int


@dataclass(frozen=True)
class CellTower:
    lac: int
    cellId: int
    rssi: int


@dataclass(frozen=True)
class WifiLbsPacket:
    recordedAt: datetime | None
    rawTime: bytes
    accessPoints: list[WifiAccessPoint]
    mcc: int | None
    mnc: int | None
    cells: list[CellTower]
    alarmFlags: int | None

    @property
    def alarms(self) -> list[str]:
        return decodeAlarmFlags(self.alarmFlags)


@dataclass(frozen=True)
class StatusPacket:
    batteryPercent: int
    softwareVersion: int
    timezoneHours: float
    statusIntervalMinutes: int
    signalStrength: int | None
    isCharging: bool | None
    temperatureRaw: int | None
    heartRate: int | None
    stepsToday: int | None
    healthIntervalMinutes: int | None
    activityCounter: int | None
    deviceLocalTime: datetime | None
    extraHex: str


@dataclass(frozen=True)
class DailyStepsPacket:
    day: date
    steps: int


@dataclass(frozen=True)
class TextPacket:
    text: str


@dataclass(frozen=True)
class ReportIntervalPacket:
    intervalSeconds: int


@dataclass(frozen=True)
class NoUploadReasonPacket:
    reasonCode: int

    @property
    def reason(self) -> str:
        return NO_UPLOAD_REASONS.get(self.reasonCode, f"unknown({self.reasonCode})")


@dataclass(frozen=True)
class FlagPacket:
    flag: int


# --------------------------------------------------------------------------- field decoders


def decodeAlarmFlags(flags: int | None) -> list[str]:
    if not flags:
        return []
    return [name for bit, name in ALARM_FLAG_NAMES.items() if flags & bit]


def decodeImei(data: bytes) -> str:
    """IMEI is 15 BCD digits left-padded to 8 bytes with one zero nibble."""
    digits = data.hex()
    return digits[1:] if digits.startswith("0") else digits


def decodeBinaryDateTime(data: bytes) -> datetime | None:
    """GPS packets: year-2000, month, day, hour, minute, second as plain binary bytes, UTC."""
    try:
        return datetime(2000 + data[0], data[1], data[2], data[3], data[4], data[5], tzinfo=timezone.utc)
    except (ValueError, IndexError):
        return None


def decodeBcdDateTime(data: bytes) -> datetime | None:
    """WiFi/LBS packets: yyMMddHHmmss as BCD digits, UTC."""
    digits = data.hex()
    if not digits.isdigit():
        return None
    try:
        return datetime.strptime(digits, "%y%m%d%H%M%S").replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def decodeCoordinate(raw: int) -> float:
    """The device sends total minutes * 30000; convert to decimal degrees."""
    return raw / 30000.0 / 60.0


def encodeCoordinate(degrees: float) -> int:
    return round(abs(degrees) * 60.0 * 30000.0)


def decodeTimezone(byte: int) -> float:
    """Integer hours when in range, otherwise the packed nibble form for fractional zones."""
    signedValue = byte - 256 if byte > 127 else byte
    if -12 <= signedValue <= 14:
        return float(signedValue)
    hours = byte & 0x0F
    highNibble = byte >> 4
    minutesByCode = {0: 0, 1: 0, 2: 15, 3: 15, 4: 30, 5: 30, 6: 45, 7: 45}
    minutes = minutesByCode.get(highNibble, 0)
    isNegative = highNibble % 2 == 1
    value = hours + minutes / 60.0
    return -value if isNegative else value


# --------------------------------------------------------------------------- packet decoders


def decodeLogin(frame: Frame) -> LoginPacket:
    if len(frame.payload) < 9:
        raise ProtocolError(f"login payload too short: {frame.hex}")
    return LoginPacket(imei=decodeImei(frame.payload[0:8]), softwareVersion=frame.payload[8])


def decodeGps(frame: Frame) -> GpsPacket:
    payload = frame.payload
    if len(payload) < 18:
        raise ProtocolError(f"gps payload too short: {frame.hex}")
    rawTime = payload[0:6]
    satellites = payload[6] & 0x0F
    latitudeRaw = int.from_bytes(payload[7:11], "big")
    longitudeRaw = int.from_bytes(payload[11:15], "big")
    speedKmh = payload[15]
    statusAndHeading = int.from_bytes(payload[16:18], "big")
    hasFix = bool(statusAndHeading & 0x1000)
    isWest = bool(statusAndHeading & 0x0800)
    isNorth = bool(statusAndHeading & 0x0400)
    headingDegrees = statusAndHeading & 0x03FF
    latitude = decodeCoordinate(latitudeRaw)
    longitude = decodeCoordinate(longitudeRaw)
    if not isNorth:
        latitude = -latitude
    if isWest:
        longitude = -longitude
    altitudeMeters = int.from_bytes(payload[18:20], "big") if len(payload) >= 20 else None
    alarmFlags = payload[20] if len(payload) >= 21 else None
    return GpsPacket(
        recordedAt=decodeBinaryDateTime(rawTime),
        rawTime=rawTime,
        satellites=satellites,
        latitude=latitude,
        longitude=longitude,
        speedKmh=speedKmh,
        headingDegrees=headingDegrees,
        hasFix=hasFix,
        altitudeMeters=altitudeMeters,
        alarmFlags=alarmFlags,
    )


def decodeWifiLbs(frame: Frame) -> WifiLbsPacket:
    """The length byte of these frames is the WiFi access-point count."""
    payload = frame.payload
    accessPointCount = frame.lengthByte
    cellSize = 9 if frame.opcode in WIFI_LBS_OPCODES_4G else 5
    if len(payload) < 6 + accessPointCount * 7 + 1:
        raise ProtocolError(f"wifi/lbs payload too short: {frame.hex}")
    rawTime = payload[0:6]
    offset = 6
    accessPoints = []
    for _ in range(accessPointCount):
        bssidBytes = payload[offset:offset + 6]
        accessPoints.append(WifiAccessPoint(bssid=":".join(f"{b:02x}" for b in bssidBytes), rssi=payload[offset + 6]))
        offset += 7
    cellCount = payload[offset]
    offset += 1
    mcc = mnc = None
    cells = []
    if cellCount > 0:
        if len(payload) < offset + 3 + cellCount * cellSize:
            raise ProtocolError(f"wifi/lbs cell data too short: {frame.hex}")
        mcc = int.from_bytes(payload[offset:offset + 2], "big")
        mnc = payload[offset + 2]
        offset += 3
        for _ in range(cellCount):
            cell = payload[offset:offset + cellSize]
            if cellSize == 9:
                cells.append(CellTower(lac=int.from_bytes(cell[0:4], "big"), cellId=int.from_bytes(cell[4:8], "big"), rssi=-cell[8]))
            else:
                cells.append(CellTower(lac=int.from_bytes(cell[0:2], "big"), cellId=int.from_bytes(cell[2:4], "big"), rssi=-cell[4]))
            offset += cellSize
    alarmFlags = payload[offset] if offset < len(payload) else None
    return WifiLbsPacket(
        recordedAt=decodeBcdDateTime(rawTime),
        rawTime=rawTime,
        accessPoints=accessPoints,
        mcc=mcc,
        mnc=mnc,
        cells=cells,
        alarmFlags=alarmFlags,
    )


def decodeStatus(frame: Frame) -> StatusPacket:
    payload = frame.payload
    if len(payload) < 4:
        raise ProtocolError(f"status payload too short: {frame.hex}")
    signalStrength = payload[4] if len(payload) >= 5 else None
    isCharging = temperatureRaw = heartRate = stepsToday = healthIntervalMinutes = None
    activityCounter = deviceLocalTime = None
    if len(payload) == 21:
        # ZX910 (QC01) layout, confirmed on firmware 30 against a day of movement:
        # base 5 | 6 bytes always zero | steps since local midnight u16 | activity counter u16 | device local clock 6 bytes
        stepsToday = int.from_bytes(payload[11:13], "big")
        activityCounter = int.from_bytes(payload[13:15], "big")
        deviceLocalTime = decodeBinaryDateTime(payload[15:21])
        if deviceLocalTime is not None:
            deviceLocalTime = deviceLocalTime.replace(tzinfo=None)  # it is the device's local wall clock, not UTC
    elif len(payload) == 13:
        # Health layout: battery ver tz interval signal charging temp(2) heartRate packed(4)
        # packed = 12 bits of timer minutes followed by 20 bits of steps since local midnight.
        isCharging = payload[5] == 1
        temperatureRaw = int.from_bytes(payload[6:8], "big")
        heartRate = payload[8]
        packed = int.from_bytes(payload[9:13], "big")
        healthIntervalMinutes = packed >> 20
        stepsToday = packed & 0xFFFFF
    elif len(payload) >= 9 and payload[8] in (0, 1):
        # Document's "plug-in recharging" variant: charging flag at index 8.
        isCharging = payload[8] == 1
    return StatusPacket(
        batteryPercent=payload[0],
        softwareVersion=payload[1],
        timezoneHours=decodeTimezone(payload[2]),
        statusIntervalMinutes=payload[3],
        signalStrength=signalStrength,
        isCharging=isCharging,
        temperatureRaw=temperatureRaw,
        heartRate=heartRate,
        stepsToday=stepsToday,
        healthIntervalMinutes=healthIntervalMinutes,
        activityCounter=activityCounter,
        deviceLocalTime=deviceLocalTime,
        extraHex=payload[5:].hex(),
    )


def decodeDailySteps(frame: Frame) -> DailyStepsPacket | None:
    """7 byte payload: BCD date yyyyMMdd + 3 byte step count. Anything else is a health echo."""
    payload = frame.payload
    if len(payload) != 7:
        return None
    digits = payload[0:4].hex()
    try:
        day = datetime.strptime(digits, "%Y%m%d").date()
    except ValueError:
        return None
    return DailyStepsPacket(day=day, steps=int.from_bytes(payload[4:7], "big"))


def decodeAsciiText(frame: Frame) -> TextPacket:
    return TextPacket(text=frame.payload.decode("ascii", errors="replace").strip("\x00"))


def decodeReportInterval(frame: Frame) -> ReportIntervalPacket:
    if len(frame.payload) < 2:
        raise ProtocolError(f"interval payload too short: {frame.hex}")
    return ReportIntervalPacket(intervalSeconds=int.from_bytes(frame.payload[0:2], "big"))


def decodeFlag(frame: Frame) -> FlagPacket:
    return FlagPacket(flag=frame.payload[0] if frame.payload else 0)


# --------------------------------------------------------------------------- server replies


def buildLoginAccepted() -> bytes:
    return buildFrame(Opcode.LOGIN)


def buildLoginRejected() -> bytes:
    return buildFrame(Opcode.LOGIN_REJECTED)


def buildTimeAck(opcode: int, rawTime: bytes) -> bytes:
    """Ack for GPS and WiFi/LBS packets: the protocol number plus the packet's own 6 time bytes, length byte 00."""
    return buildFrame(opcode, rawTime, lengthByte=0)


def buildTimeSyncReply(now: datetime) -> bytes:
    utcNow = now.astimezone(timezone.utc)
    payload = utcNow.year.to_bytes(2, "big") + bytes([utcNow.month, utcNow.day, utcNow.hour, utcNow.minute, utcNow.second])
    return buildFrame(Opcode.TIME_SYNC, payload, lengthByte=len(payload))  # the document's example uses 07, not 08


def buildSettingsReply(reportIntervalSeconds: int, gpsEnabled: bool = True, stepCounterEnabled: bool = True,
                       vibrationAlarmEnabled: bool = False) -> bytes:
    """Reply to 0x57: interval (BCD, 4 digits), switch byte, blank alarms, do-not-disturb, GPS timer, 3 empty numbers."""
    if not 0 <= reportIntervalSeconds <= 9999:
        raise ProtocolError("report interval must be 0..9999 seconds for the BCD field")
    switches = 0
    if gpsEnabled:
        switches |= 0x01
    if stepCounterEnabled:
        switches |= 0x02
    if vibrationAlarmEnabled:
        switches |= 0x04
    payload = (
        bytes.fromhex(f"{reportIntervalSeconds:04d}")
        + bytes([switches])
        + bytes(9)          # alarm clocks
        + bytes(1)          # do-not-disturb switch
        + bytes(9)          # do-not-disturb times
        + bytes(1)          # GPS timer switch
        + bytes(4)          # GPS timer window
        + b";;;"            # SOS, dad, mom numbers (empty)
    )
    return buildFrame(Opcode.SETTINGS_SYNC, payload)


def buildEcho(frame: Frame) -> bytes:
    return frame.raw


# --------------------------------------------------------------------------- server commands


def buildLocateNow(includeGps: bool = True) -> bytes:
    """0x80 uses the length byte as a flag: 01 = GPS/WiFi/LBS, 02 = WiFi/LBS only."""
    return buildFrame(Opcode.MANUAL_LOCATE, lengthByte=1 if includeGps else 2)


def buildSetReportInterval(seconds: int) -> bytes:
    if not 10 <= seconds <= 7200:
        raise ProtocolError("report interval must be 10..7200 seconds")
    return buildFrame(Opcode.SET_REPORT_INTERVAL, seconds.to_bytes(2, "big"))


def buildSetStatusInterval(minutes: int) -> bytes:
    if not 1 <= minutes <= 255:
        raise ProtocolError("status interval must be 1..255 minutes")
    return buildFrame(Opcode.STATUS, bytes([minutes]))


def buildSetHeartbeatInterval(seconds: int) -> bytes:
    if not 20 <= seconds <= 600:
        raise ProtocolError("heartbeat interval must be 20..600 seconds")
    return buildFrame(Opcode.STATUS, seconds.to_bytes(2, "big"))


def buildRequestHealthData(intervalMinutes: int = 0) -> bytes:
    """0x54 with a 2-byte payload: 0 = reply once with the health status packet (steps included),
    1..4095 = also push it every N minutes."""
    if not 0 <= intervalMinutes <= 0xFFF:
        raise ProtocolError("health data interval must be 0..4095 minutes")
    return buildFrame(Opcode.DAILY_STEPS, intervalMinutes.to_bytes(2, "big"))


def buildFindDevice(enabled: bool) -> bytes:
    return buildFrame(Opcode.FIND_DEVICE, bytes([1 if enabled else 0]))


def buildRestart() -> bytes:
    return buildFrame(Opcode.RESTART, b"\x01")


def buildShutdown() -> bytes:
    return buildFrame(Opcode.RESTART, b"\x02")


def buildLedSwitch(enabled: bool) -> bytes:
    return buildFrame(Opcode.LED_SWITCH, bytes([1 if enabled else 0]))


def buildVibrationAlarm(enabled: bool, level: int = 1) -> bytes:
    if enabled:
        return buildFrame(Opcode.VIBRATION_ALARM_ON, bytes([level]))
    return buildFrame(Opcode.VIBRATION_ALARM_OFF)


def buildGpsSwitch(enabled: bool, reportIntervalSeconds: int) -> bytes:
    """Push the 0x57 settings unasked to switch GPS on or off. It is a full settings sync, so it also carries
    the report interval and keeps the step counter on. The login sync turns GPS back on after a reboot."""
    return buildSettingsReply(reportIntervalSeconds, gpsEnabled=enabled)


def buildGpsOffWindow(enabled: bool, startTime: str = "0000", endTime: str = "0000") -> bytes:
    """0x46: GPS off from startTime to endTime (device local HHMM, BCD). The document's example uses length 05 = payload."""
    for clockTime in (startTime, endTime):
        if len(clockTime) != 4 or not clockTime.isdigit() or int(clockTime[:2]) > 23 or int(clockTime[2:]) > 59:
            raise ProtocolError(f"time must be HHMM, got {clockTime!r}")
    payload = bytes([1 if enabled else 0]) + bytes.fromhex(startTime) + bytes.fromhex(endTime)
    return buildFrame(Opcode.GPS_OFF_WINDOW, payload, lengthByte=len(payload))


def buildDisableLbs(disabled: bool) -> bytes:
    return buildFrame(Opcode.DISABLE_LBS, bytes([1 if disabled else 0]))


def buildOverspeedLimit(kmh: int) -> bytes:
    return buildFrame(Opcode.OVERSPEED, bytes([kmh & 0xFF]))


def buildServerAddress(ipv4: str, port: int) -> bytes:
    octets = [int(part) for part in ipv4.split(".")]
    if len(octets) != 4 or any(not 0 <= octet <= 255 for octet in octets):
        raise ProtocolError(f"not an IPv4 address: {ipv4}")
    return buildFrame(Opcode.SERVER_ADDRESS, bytes(octets) + port.to_bytes(2, "big"))


def buildResolvedPositionReply(latitude: float, longitude: float) -> bytes:
    """Optional 0x69 reply telling the device where the server resolved its WiFi/LBS scan to."""
    text = f"{latitude:+.6f},{longitude:+.6f}".encode("ascii")
    return buildFrame(Opcode.WIFI_LBS_2G, text)


COMMAND_BUILDERS = {
    "locateNow": lambda arguments: buildLocateNow(includeGps=bool(arguments.get("includeGps", True))),
    "setReportInterval": lambda arguments: buildSetReportInterval(int(arguments["seconds"])),
    "setStatusInterval": lambda arguments: buildSetStatusInterval(int(arguments["minutes"])),
    "setHeartbeatInterval": lambda arguments: buildSetHeartbeatInterval(int(arguments["seconds"])),
    "requestSteps": lambda arguments: buildRequestHealthData(int(arguments.get("intervalMinutes", 0))),
    "findDevice": lambda arguments: buildFindDevice(bool(arguments.get("enabled", True))),
    "restart": lambda arguments: buildRestart(),
    "shutdown": lambda arguments: buildShutdown(),
    "ledSwitch": lambda arguments: buildLedSwitch(bool(arguments.get("enabled", True))),
    "vibrationAlarm": lambda arguments: buildVibrationAlarm(bool(arguments.get("enabled", True)), int(arguments.get("level", 1))),
    "setGpsEnabled": lambda arguments: buildGpsSwitch(bool(arguments["enabled"]), int(arguments["reportIntervalSeconds"])),
    "setGpsOffWindow": lambda arguments: buildGpsOffWindow(bool(arguments.get("enabled", True)),
                                                           str(arguments.get("startTime", "0000")),
                                                           str(arguments.get("endTime", "0000"))),
    "disableLbs": lambda arguments: buildDisableLbs(bool(arguments.get("disabled", True))),
    "overspeedLimit": lambda arguments: buildOverspeedLimit(int(arguments["kmh"])),
    "setServerAddress": lambda arguments: buildServerAddress(str(arguments["ipv4"]), int(arguments["port"])),
}


def encodeCommand(name: str, arguments: dict) -> bytes:
    builder = COMMAND_BUILDERS.get(name)
    if builder is None:
        raise ProtocolError(f"unknown command {name!r}; known: {sorted(COMMAND_BUILDERS)}")
    return builder(arguments or {})
