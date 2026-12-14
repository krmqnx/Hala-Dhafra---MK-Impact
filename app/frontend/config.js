/* Same-origin API. Set window.HALA_API before this script to override or disable it. */
window.HALA_API ??= location.protocol.startsWith('http') ? '/api/v1' : '';
