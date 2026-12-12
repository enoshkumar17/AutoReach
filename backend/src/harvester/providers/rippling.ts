import { TrackedCompany, HarvestedJob } from '../types.js';
import { isStudentRole, isIndiaOrRemoteLocation } from '../filter.js';
import { BOT_USER_AGENT, paceHost } from '../utils.js';
import { buildHarvestedJobFromRaw } from './shared.js';

/**
 * Rippling ATS public v2 board API with list-first diffing to avoid N+1 overload.
 */
export async function fetchRipplingJobs(
  company: TrackedCompany,
  existingByExternalKey?: Map<string, { descriptionText?: string | null }>
): Promise<HarvestedJob[]> {
  try {
    const results: HarvestedJob[] = [];
    const maxPages = 3;

    for (let page = 0; page < maxPages; page++) {
      await paceHost('ats.rippling.com', 350);
      const listUrl = `https://ats.rippling.com/api/v2/board/${company.boardToken}/jobs?page=${page}`;
      const res = await fetch(listUrl, {
        signal: AbortSignal.timeout(7000),
        headers: { 'User-Agent': BOT_USER_AGENT },
      });

      if (!res.ok) break;
      const data: any = await res.json();
      const items: any[] = data?.items || [];
      if (items.length === 0) break;

      let detailFetches = 0;

      for (const item of items) {
        const title = item.name || item.title || '';
        const locs: string[] = Array.isArray(item.locations)
          ? item.locations.map((l: any) => l?.name || l).filter(Boolean)
          : [item.workLocation || 'Remote'];

        if (!isStudentRole(title) || !isIndiaOrRemoteLocation(locs)) {
          continue;
        }

        const externalKey = `rippling:${company.slug}:${item.id}`;
        const cached = existingByExternalKey?.get(externalKey);
        let descHtml = cached?.descriptionText || '';

        if (!descHtml && detailFetches < 8) {
          try {
            await paceHost('ats.rippling.com', 350);
            const detRes = await fetch(
              `https://ats.rippling.com/api/v2/board/${company.boardToken}/jobs/${item.id}`,
              { signal: AbortSignal.timeout(6000), headers: { 'User-Agent': BOT_USER_AGENT } }
            );
            if (detRes.ok) {
              const det: any = await detRes.json();
              descHtml =
                det?.description?.role ||
                det?.description?.company ||
                det?.description ||
                det?.descriptionHtml ||
                '';
              detailFetches++;
            }
          } catch {}
        }

        const built = buildHarvestedJobFromRaw({
          externalId: String(item.id),
          company,
          title,
          locations: locs,
          descriptionHtmlOrText: descHtml,
          rawCategory: item.department?.name,
          publishedAtIso: item.createdOn || item.createdAt,
          url: item.url || `https://ats.rippling.com/${company.boardToken}/jobs/${item.id}`,
          source: 'direct_ats',
        });
        if (built) results.push(built);
      }

      const totalPages = Number(data?.totalPages) || 1;
      if (page + 1 >= totalPages) break;
    }

    return results;
  } catch (err: any) {
    console.warn(`[Harvester:Rippling] ${company.name} notice:`, err.message);
    return [];
  }
}
