import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { HTML } from './mapHtml';

// Browser version: same Leaflet page inside an iframe. The page's postMessage bridge is shimmed to talk to this window.
const SHIM = '<script>window.ReactNativeWebView={postMessage:function(m){parent.postMessage({bloopMap:m},"*")}};</script>';
const SRC = HTML.replace('<div id="m">', `${SHIM}<div id="m">`);

export default function TrackMap({ location, track, fence, recenterKey, onTap, style }) {
  const frame = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const onMsg = (e) => {
      if (!e.data || !e.data.bloopMap) return;
      try {
        const m = JSON.parse(e.data.bloopMap);
        if (m.ready) setReady(true);
        if (m.tap && onTap) onTap(m.tap);
      } catch (err) { /* ignore malformed messages */ }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [onTap]);

  useEffect(() => {
    const win = frame.current && frame.current.contentWindow;
    if (!ready || !win || !win.update) return;
    win.update({ location, track, fence, recenter: Boolean(recenterKey) });
  }, [ready, location, track, fence, recenterKey]);

  return (
    <View style={[styles.box, style]}>
      <iframe ref={frame} title="map" srcDoc={SRC} style={{ border: 0, width: '100%', height: '100%' }} />
    </View>
  );
}

const styles = StyleSheet.create({ box: { overflow: 'hidden', backgroundColor: '#EDE7E0' } });
