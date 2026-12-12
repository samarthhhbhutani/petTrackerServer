import unittest

from trackerServer.deviceStore import DeviceStore


class DeviceStoreTests(unittest.TestCase):
    def test_deleteDeviceRemovesEveryRow(self):
        store = DeviceStore(":memory:")
        store.recordLogin("111111111111111", 1)
        store.recordLogin("222222222222222", 1)
        store.addGpsPosition("111111111111111", None, 1.0, 2.0, 0, 0, None, 5, True, [])
        store.upsertDailySteps("111111111111111", "2025-12-12", 10)
        store.addEvent("111111111111111", "login")
        store.addRawFrame("111111111111111", "in", 0x01, "7878")
        store.queueCommand("111111111111111", "locateNow", {})
        deleted = store.deleteDevice("111111111111111")
        self.assertEqual(deleted["devices"], 1)
        self.assertEqual(deleted["positions"], 1)
        self.assertEqual(deleted["dailySteps"], 1)
        self.assertEqual(deleted["pendingCommands"], 1)
        self.assertIsNone(store.getDevice("111111111111111"))
        self.assertEqual(store.listPositions("111111111111111"), [])
        self.assertIsNotNone(store.getDevice("222222222222222"))


if __name__ == "__main__":
    unittest.main()
