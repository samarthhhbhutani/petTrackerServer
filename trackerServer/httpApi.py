"""Small JSON API over the store, standard library only. Runs in its own thread with its own SQLite connection.

    GET  /devices
    GET  /devices/<imei>
    GET  /devices/<imei>/positions?limit=100
    GET  /devices/<imei>/status?limit=50
    GET  /devices/<imei>/steps
    GET  /devices/<imei>/events?limit=100
    GET  /devices/<imei>/frames?limit=100
    GET  /devices/<imei>/commands
    POST /devices/<imei>/commands      {"name": "locateNow", "arguments": {}}
    DELETE /devices/<imei>             remove the device and all its data

Static files: the mobile app's web build (trackerServer/mobileWeb, an `expo export` output) at /,
and the plain dashboard (trackerServer/webApp) at /dashboard/. If the web build is absent the
dashboard is served at / instead.
"""
from __future__ import annotations

import json
import logging
import mimetypes
from typing import Callable
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from .deviceStore import DeviceStore
from .protocolCodec import COMMAND_BUILDERS, ProtocolError, encodeCommand

logger = logging.getLogger(__name__)

DASHBOARD_DIRECTORY = Path(__file__).parent / "webApp"
MOBILE_WEB_DIRECTORY = Path(__file__).parent / "mobileWeb"
DASHBOARD_URL_PREFIX = "/dashboard"
API_URL_PREFIXES = ("/devices", "/commands")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("font/ttf", ".ttf")
mimetypes.add_type("font/woff2", ".woff2")


class TrackerApiHandler(BaseHTTPRequestHandler):
    server: "TrackerApiServer"

    def log_message(self, format: str, *args) -> None:
        logger.debug("%s " + format, self.client_address[0], *args)

    def do_OPTIONS(self) -> None:
        """CORS preflight, so the mobile app's web build (another origin) can call the API."""
        self.send_response(204)
        self.sendCorsHeaders()
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def sendCorsHeaders(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")

    def do_GET(self) -> None:
        url = urlparse(self.path)
        if not url.path.startswith(API_URL_PREFIXES):
            return self.sendStaticPath(url.path)  # pages are public; every API call they make is checked below
        if not self.isAuthorized():
            return
        query = parse_qs(url.query)
        limit = int(query.get("limit", ["100"])[0])
        parts = [part for part in url.path.split("/") if part]
        store = self.server.openStore()
        try:
            if parts == ["devices"]:
                return self.sendJson(store.listDevices())
            if len(parts) >= 2 and parts[0] == "devices":
                imei = parts[1]
                if store.getDevice(imei) is None:
                    return self.sendJson({"error": f"unknown device {imei}"}, status=404)
                if len(parts) == 2:
                    return self.sendJson(store.getDevice(imei))
                resource = parts[2]
                if resource == "positions":
                    return self.sendJson(store.listPositions(imei, limit))
                if resource == "status":
                    return self.sendJson(store.listStatusReports(imei, limit))
                if resource == "steps":
                    return self.sendJson(store.listDailySteps(imei, limit))
                if resource == "events":
                    return self.sendJson(store.listEvents(imei, limit))
                if resource == "frames":
                    return self.sendJson(store.listRawFrames(imei, limit))
                if resource == "commands":
                    return self.sendJson(store.listCommands(imei, limit))
            if parts == ["commands"]:
                return self.sendJson({"commands": sorted(COMMAND_BUILDERS)})
            self.sendJson({"error": "not found"}, status=404)
        finally:
            store.close()

    def do_POST(self) -> None:
        if not self.isAuthorized():
            return
        parts = [part for part in urlparse(self.path).path.split("/") if part]
        if len(parts) != 3 or parts[0] != "devices" or parts[2] != "commands":
            return self.sendJson({"error": "not found"}, status=404)
        imei = parts[1]
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0")) or b"{}"))
            name = body["name"]
            arguments = body.get("arguments", {})
            encodeCommand(name, arguments)  # validate now so a bad command fails here, not on the device socket
        except (json.JSONDecodeError, KeyError, ValueError, ProtocolError) as error:
            return self.sendJson({"error": str(error), "knownCommands": sorted(COMMAND_BUILDERS)}, status=400)
        store = self.server.openStore()
        try:
            if store.getDevice(imei) is None:
                return self.sendJson({"error": f"unknown device {imei}"}, status=404)
            commandId = store.queueCommand(imei, name, arguments)
        finally:
            store.close()
        sentNow = False
        if self.server.sendPendingCommandsNow is not None:
            try:
                sentNow = self.server.sendPendingCommandsNow(imei) > 0
            except Exception as error:  # the command stays queued and goes out on the device's next packet
                logger.warning("%s immediate send failed, left queued: %s", imei, error)
        self.sendJson({"id": commandId, "imei": imei, "name": name, "arguments": arguments, "sentNow": sentNow,
                       "note": "sent over the live connection" if sentNow else "tracker offline; sent on its next packet"},
                      status=200 if sentNow else 202)

    def do_DELETE(self) -> None:
        if not self.isAuthorized():
            return
        parts = [part for part in urlparse(self.path).path.split("/") if part]
        if len(parts) != 2 or parts[0] != "devices":
            return self.sendJson({"error": "not found"}, status=404)
        imei = parts[1]
        store = self.server.openStore()
        try:
            if store.getDevice(imei) is None:
                return self.sendJson({"error": f"unknown device {imei}"}, status=404)
            deleted = store.deleteDevice(imei)
        finally:
            store.close()
        logger.info("deleted device %s: %s", imei, deleted)
        self.sendJson({"imei": imei, "deleted": deleted})

    def sendStaticPath(self, urlPath: str) -> None:
        if urlPath == DASHBOARD_URL_PREFIX or urlPath.startswith(DASHBOARD_URL_PREFIX + "/"):
            directory, relativePath = DASHBOARD_DIRECTORY, urlPath[len(DASHBOARD_URL_PREFIX):]
        elif (MOBILE_WEB_DIRECTORY / "index.html").is_file():
            directory, relativePath = MOBILE_WEB_DIRECTORY, urlPath
        else:
            directory, relativePath = DASHBOARD_DIRECTORY, urlPath
        relativePath = relativePath.strip("/") or "index.html"
        filePath = (directory / relativePath).resolve()
        if directory.resolve() not in filePath.parents:
            return self.sendJson({"error": "not found"}, status=404)
        if not filePath.is_file():
            if directory is MOBILE_WEB_DIRECTORY and not filePath.suffix:
                filePath = directory / "index.html"  # app routes such as /Map reload as the single page
            else:
                return self.sendJson({"error": "not found"}, status=404)
        contentType, _ = mimetypes.guess_type(filePath.name)
        if contentType is None:
            contentType = "application/octet-stream"
        elif contentType.startswith("text/") or contentType in ("application/javascript", "application/json"):
            contentType += "; charset=utf-8"
        body = filePath.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", contentType)
        self.send_header("Content-Length", str(len(body)))
        hashedAsset = "/_expo/" in filePath.as_posix() or "/assets/" in filePath.as_posix()
        self.send_header("Cache-Control", "public, max-age=31536000, immutable" if hashedAsset else "no-cache")
        self.end_headers()
        self.wfile.write(body)

    def isAuthorized(self) -> bool:
        if not self.server.apiToken:
            return True
        if self.headers.get("Authorization") == f"Bearer {self.server.apiToken}":
            return True
        self.sendJson({"error": "unauthorized"}, status=401)
        return False

    def sendJson(self, payload, status: int = 200) -> None:
        body = json.dumps(payload, indent=2, default=str).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.sendCorsHeaders()
        self.end_headers()
        self.wfile.write(body)


class TrackerApiServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, port: int, databasePath: str, apiToken: str, sendPendingCommandsNow: Callable[[str], int] | None = None) -> None:
        super().__init__(("0.0.0.0", port), TrackerApiHandler)
        self.databasePath = databasePath
        self.apiToken = apiToken
        self.sendPendingCommandsNow = sendPendingCommandsNow  # returns how many queued commands went out on the live TCP connection

    def openStore(self) -> DeviceStore:
        return DeviceStore(self.databasePath)


def startHttpApi(port: int, databasePath: str, apiToken: str, sendPendingCommandsNow: Callable[[str], int] | None = None) -> None:
    server = TrackerApiServer(port, databasePath, apiToken, sendPendingCommandsNow)
    logger.info("HTTP API listening on 0.0.0.0:%d (auth %s)", port, "on" if apiToken else "off")
    server.serve_forever()
