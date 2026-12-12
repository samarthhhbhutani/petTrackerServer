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
"""
from __future__ import annotations

import json
import logging
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from .deviceStore import DeviceStore
from .protocolCodec import COMMAND_BUILDERS, ProtocolError, encodeCommand

logger = logging.getLogger(__name__)

WEB_APP_DIRECTORY = Path(__file__).parent / "webApp"
STATIC_FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "application/javascript; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
}


class TrackerApiHandler(BaseHTTPRequestHandler):
    server: "TrackerApiServer"

    def log_message(self, format: str, *args) -> None:
        logger.debug("%s " + format, self.client_address[0], *args)

    def do_GET(self) -> None:
        url = urlparse(self.path)
        if url.path in STATIC_FILES:
            return self.sendStaticFile(*STATIC_FILES[url.path])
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
        self.sendJson({"id": commandId, "imei": imei, "name": name, "arguments": arguments,
                       "note": "sent on the device's next packet"}, status=202)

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

    def sendStaticFile(self, fileName: str, contentType: str) -> None:
        body = (WEB_APP_DIRECTORY / fileName).read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", contentType)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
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
        self.end_headers()
        self.wfile.write(body)


class TrackerApiServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, port: int, databasePath: str, apiToken: str) -> None:
        super().__init__(("0.0.0.0", port), TrackerApiHandler)
        self.databasePath = databasePath
        self.apiToken = apiToken

    def openStore(self) -> DeviceStore:
        return DeviceStore(self.databasePath)


def startHttpApi(port: int, databasePath: str, apiToken: str) -> None:
    server = TrackerApiServer(port, databasePath, apiToken)
    logger.info("HTTP API listening on 0.0.0.0:%d (auth %s)", port, "on" if apiToken else "off")
    server.serve_forever()
