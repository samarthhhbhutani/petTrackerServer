"""Pretend to be a QC01 tracker: connect, play the protocol document's sample frames in the order the
real device uses, and check every reply the server must send. Exit code 0 means the server behaved.

    python3 -m simulator.replayDevice --host 127.0.0.1 --port 7878 [--imei 123456789012345] [--stay-connected 30]
"""
from __future__ import annotations

import argparse
import socket
import sys
import time
from datetime import datetime, timezone

sys.path.insert(0, ".")
from tests import sampleFrames as samples  # noqa: E402
from trackerServer.protocolCodec import buildFrame, Opcode  # noqa: E402


class SimulatedTracker:
    def __init__(self, host: str, port: int, imei: str) -> None:
        self.socket = socket.create_connection((host, port), timeout=5)
        self.imei = imei
        self.failures = 0

    def send(self, data: bytes, label: str) -> None:
        print(f"-> {label}: {data.hex()}")
        self.socket.sendall(data)

    def expectReply(self, label: str, expected: bytes | None = None, minimumLength: int = 0) -> bytes:
        try:
            reply = self.socket.recv(4096)
        except socket.timeout:
            reply = b""
        if expected is not None and reply != expected:
            print(f"   FAIL {label}: expected {expected.hex()} got {reply.hex() or 'nothing'}")
            self.failures += 1
        elif expected is None and len(reply) < minimumLength:
            print(f"   FAIL {label}: expected at least {minimumLength} bytes, got {reply.hex() or 'nothing'}")
            self.failures += 1
        else:
            print(f"<- {label}: {reply.hex()} ok")
        return reply

    def expectSilence(self, label: str) -> None:
        self.socket.settimeout(0.5)
        try:
            reply = self.socket.recv(4096)
            print(f"   FAIL {label}: expected no reply, got {reply.hex()}")
            self.failures += 1
        except socket.timeout:
            print(f"<- {label}: (silence) ok")
        finally:
            self.socket.settimeout(5)

    def loginFrame(self) -> bytes:
        return buildFrame(Opcode.LOGIN, bytes.fromhex("0" + self.imei) + b"\x01", lengthByte=0x0A)

    def run(self, stayConnectedSeconds: int) -> int:
        self.send(self.loginFrame(), "login")
        self.expectReply("login ack", samples.toBytes(samples.LOGIN_ACCEPTED))

        self.send(buildFrame(Opcode.FIRMWARE_STRING, b"QC01_SIMULATED_FW"), "firmware string (0xFC)")
        self.expectSilence("firmware string")

        self.send(samples.toBytes(samples.STATUS_WITH_SIGNAL), "status")
        self.expectReply("status echo", samples.toBytes(samples.STATUS_WITH_SIGNAL))

        self.send(samples.toBytes(samples.TIME_SYNC_REQUEST), "time sync request")
        reply = self.expectReply("time sync reply", minimumLength=13)
        if len(reply) >= 13 and reply[3] == Opcode.TIME_SYNC:
            year = int.from_bytes(reply[4:6], "big")
            serverTime = datetime(year, reply[6], reply[7], reply[8], reply[9], reply[10], tzinfo=timezone.utc)
            skew = abs((serverTime - datetime.now(timezone.utc)).total_seconds())
            print(f"   server time {serverTime.isoformat()} skew {skew:.0f}s")
            if skew > 5:
                print("   FAIL time sync reply is not current UTC")
                self.failures += 1

        self.send(samples.toBytes(samples.SETTINGS_REQUEST), "settings request")
        reply = self.expectReply("settings reply", minimumLength=36)
        if len(reply) >= 7 and reply[3] == Opcode.SETTINGS_SYNC:
            print(f"   report interval {reply[4:6].hex()} s, switches 0x{reply[6]:02x}")

        gpsFrame = samples.toBytes(samples.GPS_ONLINE)
        self.send(gpsFrame[:9], "gps fix, first fragment")
        time.sleep(0.2)
        self.send(gpsFrame[9:], "gps fix, second fragment")
        self.expectReply("gps ack", samples.toBytes(samples.GPS_ONLINE_ACK))

        self.send(samples.toBytes(samples.GPS_OFFLINE_WITH_ALTITUDE) + samples.toBytes(samples.HEARTBEAT), "offline gps + heartbeat in one segment")
        self.expectReply("offline gps ack", samples.toBytes(samples.GPS_OFFLINE_WITH_ALTITUDE_ACK))

        self.send(samples.toBytes(samples.WIFI_LBS_4G), "4G wifi/lbs scan")
        self.expectReply("wifi/lbs ack", samples.toBytes(samples.WIFI_LBS_4G_ACK))

        self.send(samples.toBytes(samples.STATUS_HEALTH_WITH_STEPS), "health status with live steps")
        self.expectReply("health status echo", samples.toBytes(samples.STATUS_HEALTH_WITH_STEPS))

        self.send(samples.toBytes(samples.DAILY_STEPS_4660), "daily steps")
        self.expectReply("steps echo", samples.toBytes(samples.DAILY_STEPS_4660))

        self.send(samples.toBytes(samples.ICCID), "iccid")
        self.expectSilence("iccid")

        self.send(samples.toBytes(samples.SOS), "SOS")
        self.expectSilence("SOS")

        self.send(samples.toBytes(samples.NO_UPLOAD_REASON), "no-upload reason")
        self.expectSilence("no-upload reason")

        if stayConnectedSeconds > 0:
            print(f"staying connected {stayConnectedSeconds}s, sending heartbeats; queue a command via the HTTP API to see it arrive")
            deadline = time.time() + stayConnectedSeconds
            self.socket.settimeout(5)
            while time.time() < deadline:
                self.send(samples.toBytes(samples.HEARTBEAT), "heartbeat")
                try:
                    reply = self.socket.recv(4096)
                    if reply:
                        print(f"<- server command: {reply.hex()}")
                except socket.timeout:
                    pass

        self.socket.close()
        print("PASS" if self.failures == 0 else f"{self.failures} FAILURE(S)")
        return 0 if self.failures == 0 else 1


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=7878)
    parser.add_argument("--imei", default="123456789012345")
    parser.add_argument("--stay-connected", type=int, default=0, dest="stayConnected", help="seconds to keep heartbeating after the checks")
    arguments = parser.parse_args()
    sys.exit(SimulatedTracker(arguments.host, arguments.port, arguments.imei).run(arguments.stayConnected))


if __name__ == "__main__":
    main()
