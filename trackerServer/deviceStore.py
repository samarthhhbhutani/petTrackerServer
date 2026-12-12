"""SQLite storage. One DeviceStore per thread; SQLite handles the locking (WAL mode)."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS devices (
    imei TEXT PRIMARY KEY,
    softwareVersion INTEGER,
    firmwareString TEXT,
    iccid TEXT,
    batteryPercent INTEGER,
    signalStrength INTEGER,
    isCharging INTEGER,
    timezoneHours REAL,
    stepsToday INTEGER,
    stepsUpdatedAt TEXT,
    firstSeenAt TEXT NOT NULL,
    lastSeenAt TEXT NOT NULL,
    isOnline INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS positions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    imei TEXT NOT NULL,
    receivedAt TEXT NOT NULL,
    recordedAt TEXT,
    source TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    speedKmh INTEGER,
    headingDegrees INTEGER,
    altitudeMeters INTEGER,
    satellites INTEGER,
    hasFix INTEGER,
    accessPointsJson TEXT,
    cellsJson TEXT,
    mcc INTEGER,
    mnc INTEGER,
    alarmsJson TEXT
);
CREATE INDEX IF NOT EXISTS positions_imei_receivedAt ON positions (imei, receivedAt DESC);
CREATE TABLE IF NOT EXISTS statusReports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    imei TEXT NOT NULL,
    receivedAt TEXT NOT NULL,
    batteryPercent INTEGER,
    softwareVersion INTEGER,
    timezoneHours REAL,
    statusIntervalMinutes INTEGER,
    signalStrength INTEGER,
    isCharging INTEGER,
    stepsToday INTEGER,
    heartRate INTEGER,
    temperatureRaw INTEGER,
    activityCounter INTEGER,
    extraHex TEXT
);
CREATE TABLE IF NOT EXISTS dailySteps (
    imei TEXT NOT NULL,
    day TEXT NOT NULL,
    steps INTEGER NOT NULL,
    updatedAt TEXT NOT NULL,
    PRIMARY KEY (imei, day)
);
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    imei TEXT,
    receivedAt TEXT NOT NULL,
    kind TEXT NOT NULL,
    detailsJson TEXT
);
CREATE TABLE IF NOT EXISTS rawFrames (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    imei TEXT,
    receivedAt TEXT NOT NULL,
    direction TEXT NOT NULL,
    opcode INTEGER,
    hex TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS rawFrames_imei_receivedAt ON rawFrames (imei, receivedAt DESC);
CREATE TABLE IF NOT EXISTS pendingCommands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    imei TEXT NOT NULL,
    name TEXT NOT NULL,
    argumentsJson TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    sentAt TEXT,
    failedAt TEXT,
    error TEXT
);
"""


def utcNowIso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class DeviceStore:
    def __init__(self, databasePath: str) -> None:
        Path(databasePath).parent.mkdir(parents=True, exist_ok=True)
        self.connection = sqlite3.connect(databasePath, isolation_level=None)
        self.connection.row_factory = sqlite3.Row
        self.connection.execute("PRAGMA journal_mode=WAL")
        self.connection.execute("PRAGMA busy_timeout=5000")
        self.connection.executescript(SCHEMA)
        self.addMissingColumns()

    def addMissingColumns(self) -> None:
        """Columns added after the first deploy; SQLite has no ADD COLUMN IF NOT EXISTS."""
        wanted = {"statusReports": {"activityCounter": "INTEGER"}, "devices": {"activityCounter": "INTEGER"}}
        for table, columns in wanted.items():
            existing = {row["name"] for row in self.connection.execute(f"PRAGMA table_info({table})")}
            for column, columnType in columns.items():
                if column not in existing:
                    self.connection.execute(f"ALTER TABLE {table} ADD COLUMN {column} {columnType}")

    def close(self) -> None:
        self.connection.close()

    # ------------------------------------------------------------------ devices

    def recordLogin(self, imei: str, softwareVersion: int) -> None:
        now = utcNowIso()
        self.connection.execute(
            """INSERT INTO devices (imei, softwareVersion, firstSeenAt, lastSeenAt, isOnline)
               VALUES (?, ?, ?, ?, 1)
               ON CONFLICT(imei) DO UPDATE SET softwareVersion = excluded.softwareVersion,
                                              lastSeenAt = excluded.lastSeenAt, isOnline = 1""",
            (imei, softwareVersion, now, now),
        )

    def touchDevice(self, imei: str) -> None:
        self.connection.execute("UPDATE devices SET lastSeenAt = ?, isOnline = 1 WHERE imei = ?", (utcNowIso(), imei))

    def markOffline(self, imei: str) -> None:
        self.connection.execute("UPDATE devices SET isOnline = 0 WHERE imei = ?", (imei,))

    def markAllOffline(self) -> None:
        """Called at startup: no device can be connected to a server that just started."""
        self.connection.execute("UPDATE devices SET isOnline = 0")

    def updateDeviceField(self, imei: str, field: str, value) -> None:
        if field not in {"firmwareString", "iccid", "batteryPercent", "signalStrength", "isCharging", "timezoneHours"}:
            raise ValueError(f"not an updatable device field: {field}")
        self.connection.execute(f"UPDATE devices SET {field} = ? WHERE imei = ?", (value, imei))

    def deleteDevice(self, imei: str) -> dict[str, int]:
        """Remove a device and every row that references it. Returns rows deleted per table."""
        deleted = {}
        for table in ("positions", "statusReports", "dailySteps", "events", "rawFrames", "pendingCommands", "devices"):
            deleted[table] = self.connection.execute(f"DELETE FROM {table} WHERE imei = ?", (imei,)).rowcount
        return deleted

    def listDevices(self) -> list[dict]:
        rows = self.connection.execute("SELECT * FROM devices ORDER BY lastSeenAt DESC").fetchall()
        return [dict(row) for row in rows]

    def getDevice(self, imei: str) -> dict | None:
        row = self.connection.execute("SELECT * FROM devices WHERE imei = ?", (imei,)).fetchone()
        return dict(row) if row else None

    # ------------------------------------------------------------------ positions

    def addGpsPosition(self, imei: str, recordedAt: datetime | None, latitude: float, longitude: float, speedKmh: int,
                       headingDegrees: int, altitudeMeters: int | None, satellites: int, hasFix: bool, alarms: list[str]) -> None:
        self.connection.execute(
            """INSERT INTO positions (imei, receivedAt, recordedAt, source, latitude, longitude, speedKmh, headingDegrees,
                                      altitudeMeters, satellites, hasFix, alarmsJson)
               VALUES (?, ?, ?, 'gps', ?, ?, ?, ?, ?, ?, ?, ?)""",
            (imei, utcNowIso(), recordedAt.isoformat() if recordedAt else None, latitude, longitude, speedKmh,
             headingDegrees, altitudeMeters, satellites, int(hasFix), json.dumps(alarms)),
        )

    def addWifiLbsScan(self, imei: str, recordedAt: datetime | None, accessPoints: list[dict], cells: list[dict],
                       mcc: int | None, mnc: int | None, alarms: list[str]) -> None:
        self.connection.execute(
            """INSERT INTO positions (imei, receivedAt, recordedAt, source, accessPointsJson, cellsJson, mcc, mnc, alarmsJson)
               VALUES (?, ?, ?, 'wifiLbs', ?, ?, ?, ?, ?)""",
            (imei, utcNowIso(), recordedAt.isoformat() if recordedAt else None, json.dumps(accessPoints),
             json.dumps(cells), mcc, mnc, json.dumps(alarms)),
        )

    def listPositions(self, imei: str, limit: int = 100) -> list[dict]:
        rows = self.connection.execute(
            "SELECT * FROM positions WHERE imei = ? ORDER BY id DESC LIMIT ?", (imei, limit)
        ).fetchall()
        return [rowToDict(row) for row in rows]

    # ------------------------------------------------------------------ status, steps, events, frames

    def addStatusReport(self, imei: str, batteryPercent: int, softwareVersion: int, timezoneHours: float,
                        statusIntervalMinutes: int, signalStrength: int | None, isCharging: bool | None,
                        stepsToday: int | None, heartRate: int | None, temperatureRaw: int | None,
                        activityCounter: int | None, extraHex: str) -> None:
        now = utcNowIso()
        self.connection.execute(
            """INSERT INTO statusReports (imei, receivedAt, batteryPercent, softwareVersion, timezoneHours,
                                          statusIntervalMinutes, signalStrength, isCharging, stepsToday, heartRate,
                                          temperatureRaw, activityCounter, extraHex)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (imei, now, batteryPercent, softwareVersion, timezoneHours, statusIntervalMinutes, signalStrength,
             None if isCharging is None else int(isCharging), stepsToday, heartRate, temperatureRaw, activityCounter, extraHex),
        )
        if stepsToday is not None:
            self.connection.execute("UPDATE devices SET stepsToday = ?, stepsUpdatedAt = ?, activityCounter = ? WHERE imei = ?",
                                    (stepsToday, now, activityCounter, imei))
        self.connection.execute(
            """UPDATE devices SET batteryPercent = ?, signalStrength = ?, timezoneHours = ?,
                                  isCharging = COALESCE(?, isCharging), softwareVersion = ?
               WHERE imei = ?""",
            (batteryPercent, signalStrength, timezoneHours, None if isCharging is None else int(isCharging),
             softwareVersion, imei),
        )

    def listStatusReports(self, imei: str, limit: int = 50) -> list[dict]:
        rows = self.connection.execute(
            "SELECT * FROM statusReports WHERE imei = ? ORDER BY id DESC LIMIT ?", (imei, limit)
        ).fetchall()
        return [dict(row) for row in rows]

    def upsertDailySteps(self, imei: str, day: str, steps: int) -> None:
        self.connection.execute(
            """INSERT INTO dailySteps (imei, day, steps, updatedAt) VALUES (?, ?, ?, ?)
               ON CONFLICT(imei, day) DO UPDATE SET steps = excluded.steps, updatedAt = excluded.updatedAt""",
            (imei, day, steps, utcNowIso()),
        )

    def listDailySteps(self, imei: str, limit: int = 90) -> list[dict]:
        rows = self.connection.execute(
            "SELECT * FROM dailySteps WHERE imei = ? ORDER BY day DESC LIMIT ?", (imei, limit)
        ).fetchall()
        return [dict(row) for row in rows]

    def addEvent(self, imei: str | None, kind: str, details: dict | None = None) -> None:
        self.connection.execute(
            "INSERT INTO events (imei, receivedAt, kind, detailsJson) VALUES (?, ?, ?, ?)",
            (imei, utcNowIso(), kind, json.dumps(details or {})),
        )

    def listEvents(self, imei: str, limit: int = 100) -> list[dict]:
        rows = self.connection.execute(
            "SELECT * FROM events WHERE imei = ? ORDER BY id DESC LIMIT ?", (imei, limit)
        ).fetchall()
        return [rowToDict(row) for row in rows]

    def addRawFrame(self, imei: str | None, direction: str, opcode: int | None, frameHex: str) -> None:
        self.connection.execute(
            "INSERT INTO rawFrames (imei, receivedAt, direction, opcode, hex) VALUES (?, ?, ?, ?, ?)",
            (imei, utcNowIso(), direction, opcode, frameHex),
        )

    def listRawFrames(self, imei: str, limit: int = 100) -> list[dict]:
        rows = self.connection.execute(
            "SELECT * FROM rawFrames WHERE imei = ? ORDER BY id DESC LIMIT ?", (imei, limit)
        ).fetchall()
        return [dict(row) for row in rows]

    # ------------------------------------------------------------------ commands

    def queueCommand(self, imei: str, name: str, arguments: dict) -> int:
        cursor = self.connection.execute(
            "INSERT INTO pendingCommands (imei, name, argumentsJson, createdAt) VALUES (?, ?, ?, ?)",
            (imei, name, json.dumps(arguments), utcNowIso()),
        )
        return cursor.lastrowid

    def listPendingCommands(self, imei: str) -> list[dict]:
        rows = self.connection.execute(
            "SELECT * FROM pendingCommands WHERE imei = ? AND sentAt IS NULL AND failedAt IS NULL ORDER BY id", (imei,)
        ).fetchall()
        return [rowToDict(row) for row in rows]

    def markCommandSent(self, commandId: int) -> None:
        self.connection.execute("UPDATE pendingCommands SET sentAt = ? WHERE id = ?", (utcNowIso(), commandId))

    def markCommandFailed(self, commandId: int, error: str) -> None:
        self.connection.execute("UPDATE pendingCommands SET failedAt = ?, error = ? WHERE id = ?", (utcNowIso(), error, commandId))

    def findLastSentReportInterval(self, imei: str) -> int | None:
        """The report interval from the newest interval-setting command already sent, so a settings sync
        (the device asks for one after most logins) repeats it instead of the server-wide default."""
        row = self.connection.execute(
            """SELECT argumentsJson FROM pendingCommands
               WHERE imei = ? AND sentAt IS NOT NULL AND name IN ('setReportInterval', 'setGpsEnabled')
               ORDER BY id DESC LIMIT 1""",
            (imei,),
        ).fetchone()
        if row is None:
            return None
        arguments = json.loads(row["argumentsJson"])
        return int(arguments.get("seconds", arguments.get("reportIntervalSeconds")))

    def listCommands(self, imei: str, limit: int = 50) -> list[dict]:
        rows = self.connection.execute(
            "SELECT * FROM pendingCommands WHERE imei = ? ORDER BY id DESC LIMIT ?", (imei, limit)
        ).fetchall()
        return [rowToDict(row) for row in rows]


def rowToDict(row: sqlite3.Row) -> dict:
    """Expand the *Json columns so API consumers get real objects."""
    result = dict(row)
    for key in list(result):
        if key.endswith("Json"):
            result[key[:-4]] = json.loads(result[key]) if result[key] is not None else None
            del result[key]
    return result
