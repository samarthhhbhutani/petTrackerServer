import unittest

from trackerServer.frameReader import FrameReader
from trackerServer.protocolCodec import Opcode, buildFrame
from tests import sampleFrames as samples


class FrameReaderTests(unittest.TestCase):
    def test_twoFramesInOneRead(self):
        reader = FrameReader()
        frames = reader.feed(samples.toBytes(samples.LOGIN) + samples.toBytes(samples.STATUS_BASIC))
        self.assertEqual([frame.opcode for frame in frames], [Opcode.LOGIN, Opcode.STATUS])
        self.assertEqual(frames[1].payload, bytes.fromhex("55230803"))
        self.assertEqual(reader.buffer, b"")

    def test_frameSplitAcrossReads(self):
        reader = FrameReader()
        data = samples.toBytes(samples.WIFI_LBS_4G)
        self.assertEqual(reader.feed(data[:5]), [])
        self.assertEqual(reader.feed(data[5:30]), [])
        frames = reader.feed(data[30:])
        self.assertEqual(len(frames), 1)
        self.assertEqual(frames[0].raw, data)

    def test_terminatorInsideTimeFieldDoesNotSplitGpsFrame(self):
        timeWithTerminator = bytes.fromhex("190C0D0A3217")  # 2025-12-13 10:50:23
        payload = timeWithTerminator + bytes.fromhex("9C 026B3F3E 0C22AD65 1F 3460".replace(" ", ""))
        data = buildFrame(Opcode.GPS_ONLINE, payload, lengthByte=0x12)
        frames = FrameReader().feed(data + samples.toBytes(samples.HEARTBEAT))
        self.assertEqual([frame.opcode for frame in frames], [Opcode.GPS_ONLINE, Opcode.HEARTBEAT])
        self.assertEqual(frames[0].payload, payload)

    def test_terminatorInsideWifiTimeField(self):
        data = samples.toBytes(samples.WIFI_LBS_4G.replace("160413031849", "160D0A031849"))
        frames = FrameReader().feed(data)
        self.assertEqual(len(frames), 1)
        self.assertEqual(frames[0].raw, data)

    def test_garbageBeforeFrameIsSkipped(self):
        frames = FrameReader().feed(b"\x00\x01\x02" + samples.toBytes(samples.HEARTBEAT))
        self.assertEqual([frame.opcode for frame in frames], [Opcode.HEARTBEAT])

    def test_unknownOpcodeFramedByLengthByte(self):
        data = samples.toBytes("7878 05 FC 41424344 0D0A")
        frames = FrameReader().feed(data)
        self.assertEqual(frames[0].payload, b"ABCD")

    def test_unknownOpcodeWithWrongLengthByteFallsBackToScan(self):
        data = samples.toBytes("7878 10 FC 51433031 0D0A") + samples.toBytes(samples.HEARTBEAT)
        frames = FrameReader().feed(data)
        self.assertEqual([frame.opcode for frame in frames], [Opcode.FIRMWARE_STRING, Opcode.HEARTBEAT])
        self.assertEqual(frames[0].payload, b"QC01")

    def test_statusVariantsAllFrame(self):
        for sample in (samples.STATUS_BASIC, samples.STATUS_WITH_SIGNAL, samples.STATUS_WITH_CHARGING, samples.STATUS_HEALTH_WITH_STEPS, samples.STATUS_ZX910_WITH_STEPS):
            frames = FrameReader().feed(samples.toBytes(sample) + samples.toBytes(samples.HEARTBEAT))
            self.assertEqual([frame.opcode for frame in frames], [Opcode.STATUS, Opcode.HEARTBEAT], sample)

    def test_fragmentedWifiFrameIsNotCutByLengthByteGuess(self):
        # Access-point count is 3, so a length-byte guess of 2..4 bytes would land inside the time field.
        data = samples.toBytes(samples.WIFI_LBS_4G.replace("160413031849", "0D0A13031849"))
        reader = FrameReader()
        self.assertEqual(reader.feed(data[:12]), [])
        frames = reader.feed(data[12:])
        self.assertEqual(len(frames), 1)
        self.assertEqual(frames[0].raw, data)

    def test_gpsAltitudeEqualToTerminatorKeepsLongFrame(self):
        data = samples.toBytes(samples.GPS_OFFLINE_WITH_ALTITUDE.replace("0064 11", "0D0A 11"))
        frames = FrameReader().feed(data)
        self.assertEqual(len(frames), 1)
        self.assertEqual(len(frames[0].payload), 21)

    def test_resyncKeepsTrailingHalfStartMarker(self):
        heartbeat = samples.toBytes(samples.HEARTBEAT)
        reader = FrameReader()
        self.assertEqual(reader.feed(b"\x00\x01" + heartbeat[:1]), [])
        frames = reader.feed(heartbeat[1:])
        self.assertEqual([frame.opcode for frame in frames], [Opcode.HEARTBEAT])

    def test_fragmentedUnknownOpcodeWithTerminatorInsidePayloadWaits(self):
        data = samples.toBytes("7878 09 FC 41420D0A4344 4546 0D0A")
        reader = FrameReader()
        self.assertEqual(reader.feed(data[:8]), [])  # ends right after the embedded 0D0A
        frames = reader.feed(data[8:])
        self.assertEqual(len(frames), 1)
        self.assertEqual(frames[0].payload, bytes.fromhex("41420D0A43444546"))

    def test_fragmentedStatusWaitsForRest(self):
        data = samples.toBytes(samples.STATUS_WITH_CHARGING)
        reader = FrameReader()
        self.assertEqual(reader.feed(data[:7]), [])
        frames = reader.feed(data[7:])
        self.assertEqual(len(frames), 1)
        self.assertEqual(frames[0].payload, bytes.fromhex("42400819640004 1F 01".replace(" ", "")))


if __name__ == "__main__":
    unittest.main()
