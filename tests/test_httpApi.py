import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

from trackerServer.httpApi import TrackerApiServer


class HttpApiCorsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tempDirectory = tempfile.TemporaryDirectory()
        self.server = TrackerApiServer(0, str(Path(self.tempDirectory.name) / "t.sqlite"), "")
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.tempDirectory.cleanup()

    def request(self, method: str, path: str):
        request = urllib.request.Request(f"http://127.0.0.1:{self.port}{path}", method=method)
        return urllib.request.urlopen(request, timeout=5)

    def testJsonResponsesAllowBrowserOrigins(self) -> None:
        response = self.request("GET", "/commands")
        self.assertEqual(response.headers["Access-Control-Allow-Origin"], "*")
        self.assertIn("locateNow", json.loads(response.read())["commands"])

    def testPreflightIsAnsweredWithoutAuth(self) -> None:
        response = self.request("OPTIONS", "/devices/123/commands")
        self.assertEqual(response.status, 204)
        self.assertEqual(response.headers["Access-Control-Allow-Origin"], "*")
        self.assertIn("Authorization", response.headers["Access-Control-Allow-Headers"])
        self.assertIn("POST", response.headers["Access-Control-Allow-Methods"])


if __name__ == "__main__":
    unittest.main()


class StaticFileTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tempDirectory = tempfile.TemporaryDirectory()
        self.server = TrackerApiServer(0, str(Path(self.tempDirectory.name) / "t.sqlite"), "")
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.tempDirectory.cleanup()

    def get(self, path: str):
        try:
            return urllib.request.urlopen(f"http://127.0.0.1:{self.port}{path}", timeout=5)
        except urllib.error.HTTPError as error:
            return error

    def testDashboardIsServedUnderItsPrefix(self) -> None:
        response = self.get("/dashboard/")
        self.assertEqual(response.status, 200)
        self.assertTrue(response.headers["Content-Type"].startswith("text/html"))
        self.assertIn(b"Paws", response.read())
        self.assertTrue(self.get("/dashboard/app.js").headers["Content-Type"].startswith("application/javascript"))
        self.assertTrue(self.get("/dashboard/styles.css").headers["Content-Type"].startswith("text/css"))

    def testRootServesMobileWebBuildWhenPresentElseDashboard(self) -> None:
        from trackerServer import httpApi
        response = self.get("/")
        self.assertEqual(response.status, 200)
        expectedMarker = b"_expo" if (httpApi.MOBILE_WEB_DIRECTORY / "index.html").is_file() else b"Paws"
        self.assertIn(expectedMarker, response.read())

    def testAppRoutesReloadAsTheSinglePage(self) -> None:
        from trackerServer import httpApi
        if not (httpApi.MOBILE_WEB_DIRECTORY / "index.html").is_file():
            self.skipTest("mobile web build not present")
        response = self.get("/Map")
        self.assertEqual(response.status, 200)
        self.assertIn(b"_expo", response.read())
        self.assertEqual(self.get("/missing.js").status, 404)

    def testPathTraversalAndMissingFilesAre404(self) -> None:
        self.assertEqual(self.get("/dashboard/../httpApi.py").status, 404)
        self.assertEqual(self.get("/..%2F..%2Fetc%2Fpasswd").status, 404)
        self.assertEqual(self.get("/dashboard/nothing.js").status, 404)


class ImmediateCommandSendTests(unittest.TestCase):
    def startServer(self, sendPendingCommandsNow):
        self.tempDirectory = tempfile.TemporaryDirectory()
        self.server = TrackerApiServer(0, str(Path(self.tempDirectory.name) / "t.sqlite"), "", sendPendingCommandsNow)
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        from trackerServer.deviceStore import DeviceStore
        store = DeviceStore(self.server.databasePath)
        store.recordLogin("123456789012345", 30)
        store.close()

    def tearDown(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self.tempDirectory.cleanup()

    def postCommand(self):
        body = json.dumps({"name": "findDevice", "arguments": {"enabled": True}}).encode()
        request = urllib.request.Request(f"http://127.0.0.1:{self.port}/devices/123456789012345/commands", data=body,
                                         method="POST", headers={"Content-Type": "application/json"})
        response = urllib.request.urlopen(request, timeout=5)
        return response.status, json.loads(response.read())

    def testConnectedDeviceGetsTheCommandAtOnce(self) -> None:
        asked = []
        self.startServer(lambda imei: asked.append(imei) or 1)
        status, payload = self.postCommand()
        self.assertEqual((status, payload["sentNow"], asked), (200, True, ["123456789012345"]))

    def testOfflineDeviceLeavesTheCommandQueued(self) -> None:
        self.startServer(lambda imei: 0)
        status, payload = self.postCommand()
        self.assertEqual((status, payload["sentNow"]), (202, False))
        self.assertIn("next packet", payload["note"])
