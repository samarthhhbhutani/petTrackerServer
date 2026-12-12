"""TCP listener for the tracker plus the HTTP API, configured from environment variables.

    TRACKER_TCP_PORT                 default 7878
    TRACKER_HTTP_PORT                default 8080 (0 disables the API)
    TRACKER_DB_PATH                  default data/tracker.sqlite
    TRACKER_ALLOWED_IMEIS            comma separated; empty accepts every device
    TRACKER_REPORT_INTERVAL_SECONDS  default 60, sent in the settings reply
    TRACKER_API_TOKEN                bearer token for the HTTP API; empty disables auth
    TRACKER_LOG_LEVEL                default INFO
"""
from __future__ import annotations

import asyncio
import logging
import os
import signal
import threading

from .deviceStore import DeviceStore
from .frameReader import FrameReader
from .httpApi import startHttpApi
from .packetHandlers import DeviceSession, ServerSettings, handleFrame, pendingCommandFrames

logger = logging.getLogger("trackerServer")

IDLE_TIMEOUT_SECONDS = 30 * 60  # heartbeat interval maxes at 600 s; three misses means the device is gone


SEND_NOW_TIMEOUT_SECONDS = 5


class TrackerTcpServer:
    def __init__(self, databasePath: str, settings: ServerSettings) -> None:
        self.databasePath = databasePath
        self.settings = settings
        self.store: DeviceStore | None = None
        self.loop: asyncio.AbstractEventLoop | None = None
        self.liveSessions: dict[str, tuple[DeviceSession, asyncio.StreamWriter]] = {}  # imei -> open connection

    async def serve(self, host: str, port: int) -> None:
        self.loop = asyncio.get_running_loop()
        self.store = DeviceStore(self.databasePath)
        self.store.markAllOffline()
        server = await asyncio.start_server(self.handleConnection, host, port)
        logger.info("tracker TCP listening on %s:%d", host, port)
        async with server:
            await server.serve_forever()

    async def handleConnection(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        peerHost, peerPort = writer.get_extra_info("peername")[:2]
        session = DeviceSession(peer=f"{peerHost}:{peerPort}")
        frameReader = FrameReader()
        logger.info("connection from %s", session.peer)
        try:
            while True:
                try:
                    data = await asyncio.wait_for(reader.read(4096), timeout=IDLE_TIMEOUT_SECONDS)
                except asyncio.TimeoutError:
                    logger.info("%s idle for %ds, closing", session.imei or session.peer, IDLE_TIMEOUT_SECONDS)
                    break
                if not data:
                    break
                logger.debug("%s <- %s", session.imei or session.peer, data.hex())
                for frame in frameReader.feed(data):
                    for reply in handleFrame(frame, session, self.store, self.settings):
                        await self.send(writer, session, reply)
                    if session.rejected:
                        return
                    if session.imei:
                        self.liveSessions[session.imei] = (session, writer)
                        await self.flushPendingCommands(session.imei)
        except (ConnectionResetError, asyncio.IncompleteReadError, BrokenPipeError) as error:
            logger.info("%s connection dropped: %s", session.imei or session.peer, error)
        finally:
            if session.imei:
                if self.liveSessions.get(session.imei, (None, None))[1] is writer:
                    del self.liveSessions[session.imei]
                self.store.markOffline(session.imei)
                self.store.addEvent(session.imei, "disconnected", {"peer": session.peer, "frames": session.framesReceived})
            logger.info("%s disconnected after %d frames", session.imei or session.peer, session.framesReceived)
            writer.close()
            try:
                await writer.wait_closed()
            except (ConnectionResetError, BrokenPipeError, OSError):
                pass

    async def flushPendingCommands(self, imei: str) -> int:
        """Write every queued command for a connected device. Returns how many went out (0 when it is offline)."""
        liveSession = self.liveSessions.get(imei)
        if liveSession is None:
            return 0
        session, writer = liveSession
        sentCount = 0
        for commandId, commandName, commandBytes in pendingCommandFrames(session, self.store):
            await self.send(writer, session, commandBytes)
            self.store.markCommandSent(commandId)
            logger.info("%s command %s sent", imei, commandName)
            sentCount += 1
        return sentCount

    def flushPendingCommandsNow(self, imei: str) -> int:
        """Thread-safe entry point for the HTTP API: send queued commands over the live connection right away."""
        if self.loop is None or imei not in self.liveSessions:
            return 0
        future = asyncio.run_coroutine_threadsafe(self.flushPendingCommands(imei), self.loop)
        return future.result(timeout=SEND_NOW_TIMEOUT_SECONDS)

    async def send(self, writer: asyncio.StreamWriter, session: DeviceSession, data: bytes) -> None:
        logger.debug("%s -> %s", session.imei or session.peer, data.hex())
        self.store.addRawFrame(session.imei, "out", data[3] if len(data) > 3 else None, data.hex())
        writer.write(data)
        await writer.drain()


def loadSettingsFromEnvironment() -> tuple[str, int, int, ServerSettings, str]:
    databasePath = os.environ.get("TRACKER_DB_PATH", "data/tracker.sqlite")
    tcpPort = int(os.environ.get("TRACKER_TCP_PORT", "7878"))
    httpPort = int(os.environ.get("TRACKER_HTTP_PORT", "8080"))
    allowedImeis = frozenset(imei.strip() for imei in os.environ.get("TRACKER_ALLOWED_IMEIS", "").split(",") if imei.strip())
    settings = ServerSettings(
        reportIntervalSeconds=int(os.environ.get("TRACKER_REPORT_INTERVAL_SECONDS", "60")),
        allowedImeis=allowedImeis,
    )
    apiToken = os.environ.get("TRACKER_API_TOKEN", "")
    return databasePath, tcpPort, httpPort, settings, apiToken


async def runServer() -> None:
    databasePath, tcpPort, httpPort, settings, apiToken = loadSettingsFromEnvironment()
    logger.info("allowed IMEIs: %s", ", ".join(sorted(settings.allowedImeis)) or "any")
    tcpServer = TrackerTcpServer(databasePath, settings)
    if httpPort:
        httpThread = threading.Thread(target=startHttpApi, args=(httpPort, databasePath, apiToken, tcpServer.flushPendingCommandsNow),
                                      daemon=True, name="httpApi")
        httpThread.start()
    stopEvent = asyncio.Event()
    loop = asyncio.get_running_loop()
    for signalNumber in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(signalNumber, stopEvent.set)
        except NotImplementedError:
            pass  # Windows event loops cannot install signal handlers; Ctrl+C still stops the process
    serveTask = asyncio.create_task(tcpServer.serve("0.0.0.0", tcpPort))
    await stopEvent.wait()
    logger.info("shutting down")
    serveTask.cancel()
    try:
        await serveTask
    except asyncio.CancelledError:
        pass


def main() -> None:
    logging.basicConfig(
        level=os.environ.get("TRACKER_LOG_LEVEL", "INFO").upper(),
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    asyncio.run(runServer())


if __name__ == "__main__":
    main()
