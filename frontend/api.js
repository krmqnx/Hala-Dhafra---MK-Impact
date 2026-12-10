(() => {
  const API_BASE = typeof window.HALA_API === 'string' ? window.HALA_API.replace(/\/+$/, '') : '';
  window.api = async (path, opts = {}) => {
    if (!API_BASE) return null;
    const {body, headers, ...rest} = opts;
    try {
      const response = await fetch(API_BASE + path, {
        ...rest, credentials:'include', cache:'no-store',
        signal:AbortSignal.timeout(12000),
        headers:{...headers, ...(body === undefined ? {} : {'Content-Type':'application/json'})},
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      const data = await response.json().catch(() => ({}));
      if ([502,503,504].includes(response.status)) return null;
      return response.ok ? data : {apiError:true,status:response.status,error:data.error};
    } catch {
      return null;
    }
  };
})();
