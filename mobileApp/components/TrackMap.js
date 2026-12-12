import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { HTML } from './mapHtml';

export default function TrackMap({ location, track, fence, recenterKey, onTap, style }) {
  const ref = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!ready || !ref.current) return;
    const payload = { location, track, fence, recenter: Boolean(recenterKey) };
    ref.current.injectJavaScript(`window.update(${JSON.stringify(payload)});true;`);
  }, [ready, location, track, fence, recenterKey]);

  return (
    <View style={[styles.box, style]}>
      <WebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html: HTML }}
        javaScriptEnabled
        onMessage={(e) => {
          try {
            const m = JSON.parse(e.nativeEvent.data);
            if (m.ready) setReady(true);
            if (m.tap && onTap) onTap(m.tap);
          } catch (err) { /* ignore malformed messages */ }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({ box: { overflow: 'hidden', backgroundColor: '#EDE7E0' } });
