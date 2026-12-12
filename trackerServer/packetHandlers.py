"""Turn one decoded frame into storage writes and the bytes the device must get back."""
from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import datetime, timezone

from . import protocolCodec as codec
from .deviceStore import DeviceStore
from .protocolCodec import Frame, Opcode, ProtocolError

logger = logging.getLogger(__name__)


@dataclass
class ServerSettings:
    reportIntervalSeconds: int = 60
    allowedImeis: frozenset[str] = frozenset()  # empty = accept every device

    def isAllowed(self, imei: str) -> bool:
        return not self.allowedImeis or imei in self.allowedImeis


@dataclass
class DeviceSession:
    peer: str
    imei: str | None = None
    softwareVersion: int | None = None
    rejected: bool = False
    framesReceived: int = 0


def handleFrame(frame: Frame, session: DeviceSession, store: DeviceStore, settings: ServerSettings) -> list[bytes]:
    session.framesReceived += 1
    store.addRawFrame(session.imei, "in", frame.opcode, frame.hex)
    if session.imei:
        store.touchDevice(session.imei)

    if frame.opcode == Opcode.LOGIN:
        return handleLogin(frame, session, store, settings)

    if session.imei is None:
        logger.warning("%s sent 0x%02x before login, ignoring: %s", session.peer, frame.opcode, frame.hex)
        return []

    try:
        if frame.opcode in codec.GPS_OPCODES:
            return handleGps(frame, session, store)
        if frame.opcode in codec.WIFI_LBS_OPCODES:
            return handleWifiLbs(frame, session, store)
        if frame.opcode == Opcode.STATUS:
            return handleStatus(frame, session, store)
        if frame.opcode == Opcode.HEARTBEAT:
            return []
        if frame.opcode == Opcode.TIME_SYNC:
            return [codec.buildTimeSyncReply(datetime.now(timezone.utc))]
        if frame.opcode == Opcode.SETTINGS_SYNC:
            reportIntervalSeconds = store.findLastSentReportInterval(session.imei) or settings.reportIntervalSeconds
            return [codec.buildSettingsReply(reportIntervalSeconds)]
        if frame.opcode == Opcode.DAILY_STEPS:
            return handleDailySteps(frame, session, store)
        if frame.opcode == Opcode.ICCID:
            store.updateDeviceField(session.imei, "iccid", codec.decodeAsciiText(frame).text)
            return []
        if frame.opcode == Opcode.FIRMWARE_STRING:
            store.updateDeviceField(session.imei, "firmwareString", codec.decodeAsciiText(frame).text)
            return []
        if frame.opcode == Opcode.REPORT_INTERVAL_FROM_SMS:
            store.addEvent(session.imei, "reportIntervalChangedBySms", {"seconds": codec.decodeReportInterval(frame).intervalSeconds})
            return [codec.buildEcho(frame)]
        if frame.opcode == Opcode.MANUAL_LOCATE:
            reason = codec.NoUploadReasonPacket(codec.decodeFlag(frame).flag)
            store.addEvent(session.imei, "locationNotUploaded", {"reason": reason.reason, "code": reason.reasonCode})
            return []
        if frame.opcode == Opcode.FACTORY_RESET:
            store.addEvent(session.imei, "factoryReset")
            return [codec.buildEcho(frame)]
        if frame.opcode == Opcode.PASSWORD_RECOVERY:
            store.addEvent(session.imei, "passwordRecoveryRequested")
            return [codec.buildEcho(frame)]
        if frame.opcode == Opcode.WHITELIST_SYNC:
            return [codec.buildFrame(Opcode.WHITELIST_SYNC)]  # empty whitelist
        return handleSimpleEvent(frame, session, store)
    except ProtocolError as error:
        logger.warning("%s undecodable 0x%02x: %s", session.imei, frame.opcode, error)
        store.addEvent(session.imei, "undecodableFrame", {"opcode": frame.opcode, "hex": frame.hex, "error": str(error)})
        return []
    except Exception as error:  # a decoder or storage bug must not cost the device its connection
        logger.exception("%s handler failed on 0x%02x %s", session.imei, frame.opcode, frame.hex)
        try:
            store.addEvent(session.imei, "handlerError", {"opcode": frame.opcode, "hex": frame.hex, "error": repr(error)})
        except Exception:
            logger.exception("could not record handler error")
        return []


def handleLogin(frame: Frame, session: DeviceSession, store: DeviceStore, settings: ServerSettings) -> list[bytes]:
    try:
        login = codec.decodeLogin(frame)
    except ProtocolError as error:
        logger.warning("%s bad login frame: %s", session.peer, error)
        return [codec.buildLoginRejected()]
    if not settings.isAllowed(login.imei):
        logger.warning("%s login from IMEI %s not in allow list, rejecting", session.peer, login.imei)
        store.addEvent(login.imei, "loginRejected", {"peer": session.peer})
        session.rejected = True
        return [codec.buildLoginRejected()]
    session.imei = login.imei
    session.softwareVersion = login.softwareVersion
    store.recordLogin(login.imei, login.softwareVersion)
    store.addEvent(login.imei, "login", {"peer": session.peer, "softwareVersion": login.softwareVersion})
    logger.info("%s logged in from %s (software version %d)", login.imei, session.peer, login.softwareVersion)
    return [codec.buildLoginAccepted()]


def handleGps(frame: Frame, session: DeviceSession, store: DeviceStore) -> list[bytes]:
    gps = codec.decodeGps(frame)
    store.addGpsPosition(session.imei, gps.recordedAt, gps.latitude, gps.longitude, gps.speedKmh, gps.headingDegrees,
                         gps.altitudeMeters, gps.satellites, gps.hasFix, gps.alarms)
    for alarm in gps.alarms:
        store.addEvent(session.imei, alarm, {"source": "gps"})
    logger.info("%s gps %s lat=%.6f lon=%.6f fix=%s sats=%d speed=%d",
                session.imei, gps.recordedAt, gps.latitude, gps.longitude, gps.hasFix, gps.satellites, gps.speedKmh)
    return [codec.buildTimeAck(frame.opcode, gps.rawTime)]


def handleWifiLbs(frame: Frame, session: DeviceSession, store: DeviceStore) -> list[bytes]:
    scan = codec.decodeWifiLbs(frame)
    store.addWifiLbsScan(
        session.imei, scan.recordedAt,
        [{"bssid": ap.bssid, "rssi": ap.rssi} for ap in scan.accessPoints],
        [{"lac": cell.lac, "cellId": cell.cellId, "rssi": cell.rssi} for cell in scan.cells],
        scan.mcc, scan.mnc, scan.alarms,
    )
    for alarm in scan.alarms:
        store.addEvent(session.imei, alarm, {"source": "wifiLbs"})
    logger.info("%s wifi/lbs %s aps=%d cells=%d mcc=%s mnc=%s",
                session.imei, scan.recordedAt, len(scan.accessPoints), len(scan.cells), scan.mcc, scan.mnc)
    return [codec.buildTimeAck(frame.opcode, scan.rawTime)]


def handleStatus(frame: Frame, session: DeviceSession, store: DeviceStore) -> list[bytes]:
    status = codec.decodeStatus(frame)
    store.addStatusReport(session.imei, status.batteryPercent, status.softwareVersion, status.timezoneHours,
                          status.statusIntervalMinutes, status.signalStrength, status.isCharging, status.stepsToday,
                          status.heartRate, status.temperatureRaw, status.activityCounter, status.extraHex)
    if status.stepsToday is not None and status.deviceLocalTime is not None:
        # The count is "since the device's local midnight", so the device clock names the day.
        store.upsertDailySteps(session.imei, status.deviceLocalTime.date().isoformat(), status.stepsToday)
    logger.info("%s status battery=%d%% signal=%s tz=%+.2f interval=%dmin steps=%s activity=%s deviceTime=%s",
                session.imei, status.batteryPercent, status.signalStrength, status.timezoneHours,
                status.statusIntervalMinutes, status.stepsToday, status.activityCounter, status.deviceLocalTime)
    return [codec.buildEcho(frame)]


def handleDailySteps(frame: Frame, session: DeviceSession, store: DeviceStore) -> list[bytes]:
    steps = codec.decodeDailySteps(frame)
    if steps is None:
        store.addEvent(session.imei, "stepsHealthEcho", {"hex": frame.hex})
    else:
        store.upsertDailySteps(session.imei, steps.day.isoformat(), steps.steps)
        logger.info("%s steps %s = %d", session.imei, steps.day, steps.steps)
    return [codec.buildEcho(frame)]


SIMPLE_EVENT_NAMES = {
    Opcode.SOS_ALARM: "sos",
    Opcode.VIBRATION_ALARM: "vibration",
    Opcode.CHARGING_COMPLETE: "chargingComplete",
    Opcode.CHARGER_CONNECTED: "chargerConnected",
    Opcode.CHARGER_DISCONNECTED: "chargerDisconnected",
    Opcode.SLEEP: "enteringSleep",
    Opcode.WEAR_STATE: "wearState",
    Opcode.OVERSPEED: "overspeed",
    Opcode.SOS_NUMBER: "callingSosNumber",
}


def handleSimpleEvent(frame: Frame, session: DeviceSession, store: DeviceStore) -> list[bytes]:
    name = SIMPLE_EVENT_NAMES.get(frame.opcode)
    details = {"hex": frame.hex}
    if frame.opcode == Opcode.CHARGING_COMPLETE and frame.lengthByte == 2:
        name = "lowBattery"
    if frame.opcode == Opcode.WEAR_STATE:
        details["worn"] = codec.decodeFlag(frame).flag == 1
    if frame.opcode == Opcode.OVERSPEED:
        details["speedKmh"] = codec.decodeFlag(frame).flag
    if name is None:
        name = f"unknownOpcode0x{frame.opcode:02X}"
        logger.warning("%s unknown opcode 0x%02x: %s", session.imei, frame.opcode, frame.hex)
    else:
        logger.info("%s event %s", session.imei, name)
    store.addEvent(session.imei, name, details)
    if frame.opcode == Opcode.SLEEP:
        store.markOffline(session.imei)
    return []


def pendingCommandFrames(session: DeviceSession, store: DeviceStore) -> list[tuple[int, str, bytes]]:
    """Encode queued commands for this device. Commands that cannot be encoded are marked failed, not sent."""
    if session.imei is None:
        return []
    encoded = []
    for command in store.listPendingCommands(session.imei):
        try:
            encoded.append((command["id"], command["name"], codec.encodeCommand(command["name"], command["arguments"])))
        except (ProtocolError, KeyError, ValueError) as error:
            logger.error("%s dropping bad command %s: %s", session.imei, command["name"], error)
            store.addEvent(session.imei, "commandRejected", {"name": command["name"], "error": str(error)})
            store.markCommandFailed(command["id"], str(error))
    return encoded
