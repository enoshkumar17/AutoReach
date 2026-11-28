/**
 * Fast asynchronous link health-checker that tests whether a job URL is active
 */
export async function verifyJobUrl(url: string, timeoutMs = 5000): Promise<{ isAlive: boolean; statusCode: number | null }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    // Try HEAD first for maximum speed & minimal bandwidth
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'HEAD',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AutoReach/5.0',
        },
        redirect: 'follow',
      });
    } catch {
      // Some career portals reject HEAD; fallback to lightweight GET with small range
      res = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AutoReach/5.0',
          'Range': 'bytes=0-1024',
        },
        redirect: 'follow',
      });
    } finally {
      clearTimeout(timer);
    }

    const isAlive = res.status >= 200 && res.status < 400;
    return { isAlive, statusCode: res.status };
  } catch {
    return { isAlive: false, statusCode: null };
  }
}
