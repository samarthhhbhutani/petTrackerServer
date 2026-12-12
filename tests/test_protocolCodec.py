import unittest
from datetime import datetime, timezone

from trackerServer import protocolCodec as codec
from trackerServer.frameReader import splitOneFrame
from tests import sampleFrames as samples


def parse(spacedHex: str) -> codec.Frame:
    frame, consumed = splitOneFrame(samples.toBytes(spacedHex))
    assert frame is not None, f"could not frame {spacedHex}"
    return frame


class LoginTests(unittest.TestCase):
    def test_decodesBcdImeiAndVersion(self):
        login = codec.decodeLogin(parse(samples.LOGIN))
        self.assertEqual(login.imei, "123456789012345")
        self.assertEqual(login.softwareVersion, 1)

    def test_loginReplies(self):
        self.assertEqual(codec.buildLoginAccepted(), samples.toBytes(samples.LOGIN_ACCEPTED))
        self.assertEqual(codec.buildLoginRejected(), samples.toBytes("7878 01 44 0D0A"))


class GpsTests(unittest.TestCase):
    def test_decodesDocumentExample(self):
        gps = codec.decodeGps(parse(samples.GPS_ONLINE))
        self.assertEqual(gps.recordedAt, datetime(2010, 3, 23, 15, 50, 23, tzinfo=timezone.utc))
        self.assertEqual(gps.satellites, 12)
        self.assertAlmostEqual(gps.latitude, 22.546097, places=5)
        self.assertAlmostEqual(gps.longitude, 113.110669, places=5)
        self.assertEqual(gps.speedKmh, 31)
        self.assertEqual(gps.headingDegrees, 96)
        self.assertTrue(gps.hasFix)
        self.assertIsNone(gps.altitudeMeters)
        self.assertEqual(gps.alarms, [])

    def test_decodesAltitudeAndAlarms(self):
        gps = codec.decodeGps(parse(samples.GPS_OFFLINE_WITH_ALTITUDE))
        self.assertEqual(gps.recordedAt, datetime(2018, 11, 5, 3, 13, 36, tzinfo=timezone.utc))
        self.assertEqual(gps.altitudeMeters, 100)
        self.assertEqual(gps.alarms, ["vibration", "lowBattery"])

    def test_coordinateRoundTrip(self):
        self.assertEqual(codec.encodeCoordinate(22 + 32.7658 / 60), 0x026B3F3E)

    def test_timeAckEchoesRawTime(self):
        frame = parse(samples.GPS_ONLINE)
        gps = codec.decodeGps(frame)
        self.assertEqual(codec.buildTimeAck(frame.opcode, gps.rawTime), samples.toBytes(samples.GPS_ONLINE_ACK))
        frame = parse(samples.GPS_OFFLINE_WITH_ALTITUDE)
        gps = codec.decodeGps(frame)
        self.assertEqual(codec.buildTimeAck(frame.opcode, gps.rawTime), samples.toBytes(samples.GPS_OFFLINE_WITH_ALTITUDE_ACK))


class WifiLbsTests(unittest.TestCase):
    def test_decodes4gExample(self):
        frame = parse(samples.WIFI_LBS_4G)
        scan = codec.decodeWifiLbs(frame)
        self.assertEqual(scan.recordedAt, datetime(2016, 4, 13, 3, 18, 49, tzinfo=timezone.utc))
        self.assertEqual(len(scan.accessPoints), 3)
        self.assertEqual(scan.accessPoints[0].bssid, "14:75:90:5b:d3:0e")
        self.assertEqual(scan.accessPoints[0].rssi, 0x25)
        self.assertEqual((scan.mcc, scan.mnc), (460, 0))
        self.assertEqual(len(scan.cells), 4)
        self.assertEqual(scan.cells[0].lac, 10342)
        self.assertEqual(scan.cells[0].cellId, 9494338)
        self.assertEqual(scan.cells[0].rssi, -95)
        self.assertEqual(scan.alarmFlags, 0)
        self.assertEqual(codec.buildTimeAck(frame.opcode, scan.rawTime), samples.toBytes(samples.WIFI_LBS_4G_ACK))

    def test_decodes2gExample(self):
        scan = codec.decodeWifiLbs(parse(samples.WIFI_LBS_2G))
        self.assertEqual(len(scan.accessPoints), 3)
        self.assertEqual(len(scan.cells), 5)
        self.assertEqual(scan.cells[0].lac, 10342)
        self.assertEqual(scan.cells[0].cellId, 3873)
        self.assertEqual(scan.cells[0].rssi, -50)
        self.assertIsNone(scan.alarmFlags)

    def test_decodesLbsOnly(self):
        frame = parse(samples.LBS_ONLY_2G)
        scan = codec.decodeWifiLbs(frame)
        self.assertEqual(scan.accessPoints, [])
        self.assertEqual(len(scan.cells), 5)
        self.assertEqual(codec.buildTimeAck(frame.opcode, scan.rawTime), samples.toBytes(samples.WIFI_LBS_ACK_2G))


class StatusTests(unittest.TestCase):
    def test_basicStatus(self):
        status = codec.decodeStatus(parse(samples.STATUS_BASIC))
        self.assertEqual((status.batteryPercent, status.softwareVersion, status.timezoneHours, status.statusIntervalMinutes),
                         (85, 35, 8.0, 3))
        self.assertIsNone(status.signalStrength)

    def test_statusWithSignalAndCharging(self):
        status = codec.decodeStatus(parse(samples.STATUS_WITH_SIGNAL))
        self.assertEqual(status.signalStrength, 100)
        status = codec.decodeStatus(parse(samples.STATUS_WITH_CHARGING))
        self.assertEqual(status.batteryPercent, 66)
        self.assertTrue(status.isCharging)

    def test_healthStatusCarriesLiveSteps(self):
        status = codec.decodeStatus(parse(samples.STATUS_HEALTH_WITH_STEPS))
        self.assertEqual(status.batteryPercent, 66)
        self.assertEqual(status.signalStrength, 100)
        self.assertFalse(status.isCharging)
        self.assertEqual(status.temperatureRaw, 0x0168)
        self.assertEqual(status.heartRate, 72)
        self.assertEqual(status.healthIntervalMinutes, 480)
        self.assertEqual(status.stepsToday, 4660)

    def test_zx910StatusCarriesStepsAndDeviceClock(self):
        status = codec.decodeStatus(parse(samples.STATUS_ZX910_WITH_STEPS))
        self.assertEqual(status.batteryPercent, 13)
        self.assertEqual(status.signalStrength, 54)
        self.assertEqual(status.stepsToday, 3100)
        self.assertEqual(status.activityCounter, 127)
        self.assertEqual(status.deviceLocalTime, datetime(2026, 12, 12, 11, 6, 12))
        self.assertIsNone(status.heartRate)

    def test_plainStatusHasNoSteps(self):
        self.assertIsNone(codec.decodeStatus(parse(samples.STATUS_WITH_SIGNAL)).stepsToday)

    def test_timezoneEncodings(self):
        self.assertEqual(codec.decodeTimezone(0x08), 8.0)
        self.assertEqual(codec.decodeTimezone(0xF8), -8.0)
        self.assertEqual(codec.decodeTimezone(0x18), -8.0)
        self.assertEqual(codec.decodeTimezone(0x28), 8.25)
        self.assertEqual(codec.decodeTimezone(0x38), -8.25)
        self.assertEqual(codec.decodeTimezone(0x45), 5.5)


class StepsTests(unittest.TestCase):
    def test_dailySteps(self):
        steps = codec.decodeDailySteps(parse(samples.DAILY_STEPS_4660))
        self.assertEqual(steps.day.isoformat(), "2025-12-12")
        self.assertEqual(steps.steps, 4660)
        self.assertEqual(codec.decodeDailySteps(parse(samples.DAILY_STEPS_ZERO)).steps, 0)


class ReplyTests(unittest.TestCase):
    def test_timeSyncReplyMatchesDocument(self):
        reply = codec.buildTimeSyncReply(datetime(2016, 7, 5, 5, 55, 24, tzinfo=timezone.utc))
        self.assertEqual(reply, samples.toBytes(samples.TIME_SYNC_REPLY_2016_07_05))

    def test_settingsReplyMatchesDocument(self):
        reply = codec.buildSettingsReply(60, gpsEnabled=True, stepCounterEnabled=False)
        self.assertEqual(reply, samples.toBytes(samples.SETTINGS_REPLY_DOC_EXAMPLE))

    def test_settingsReplyWithSteps(self):
        reply = codec.buildSettingsReply(300)
        self.assertEqual(reply[4:7], bytes.fromhex("030003"))

    def test_iccid(self):
        self.assertEqual(codec.decodeAsciiText(parse(samples.ICCID)).text, "12345678901234567890")


class CommandTests(unittest.TestCase):
    def test_serverAddress(self):
        self.assertEqual(codec.buildServerAddress("120.237.110.136", 6063), samples.toBytes(samples.SERVER_ADDRESS_COMMAND))

    def test_locateNowUsesLengthByteAsFlag(self):
        self.assertEqual(codec.buildLocateNow(), samples.toBytes(samples.LOCATE_NOW_COMMAND))
        self.assertEqual(codec.buildLocateNow(includeGps=False), samples.toBytes("7878 02 80 0D0A"))

    def test_requestSteps(self):
        self.assertEqual(codec.encodeCommand("requestSteps", {}), samples.toBytes(samples.REQUEST_STEPS_ONCE_COMMAND))
        self.assertEqual(codec.encodeCommand("requestSteps", {"intervalMinutes": 30}),
                         samples.toBytes(samples.REQUEST_STEPS_EVERY_30_MIN_COMMAND))

    def test_reportInterval(self):
        self.assertEqual(codec.encodeCommand("setReportInterval", {"seconds": 80}), samples.toBytes(samples.SET_INTERVAL_80S_COMMAND))
        with self.assertRaises(codec.ProtocolError):
            codec.encodeCommand("setReportInterval", {"seconds": 5})
        with self.assertRaises(codec.ProtocolError):
            codec.encodeCommand("noSuchCommand", {})

    def test_gpsSwitchIsSettingsPushWithGpsBit(self):
        gpsOff = codec.encodeCommand("setGpsEnabled", {"enabled": False, "reportIntervalSeconds": 120})
        self.assertEqual(gpsOff[3], codec.Opcode.SETTINGS_SYNC)
        self.assertEqual(gpsOff[4:7], bytes.fromhex("012002"))  # 120 s BCD, steps on, GPS off
        gpsOn = codec.encodeCommand("setGpsEnabled", {"enabled": True, "reportIntervalSeconds": 120})
        self.assertEqual(gpsOn[4:7], bytes.fromhex("012003"))
        with self.assertRaises(KeyError):
            codec.encodeCommand("setGpsEnabled", {"enabled": False})

    def test_gpsOffWindowMatchesDocument(self):
        self.assertEqual(codec.encodeCommand("setGpsOffWindow", {"startTime": "1130", "endTime": "1230"}),
                         samples.toBytes("7878 05 46 01 1130 1230 0D0A"))
        self.assertEqual(codec.encodeCommand("setGpsOffWindow", {"enabled": False}),
                         samples.toBytes("7878 05 46 00 0000 0000 0D0A"))
        with self.assertRaises(codec.ProtocolError):
            codec.encodeCommand("setGpsOffWindow", {"startTime": "2460", "endTime": "0000"})


if __name__ == "__main__":
    unittest.main()
