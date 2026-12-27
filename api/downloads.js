let cachedStats = {
  count: 0,
  version: '1.1.1',
  downloadUrl: 'https://github.com/iamHeroXD/alchemia-desktop/releases/latest/download/Alchemia-Setup-1.1.1.exe',
  sizeMb: '80.2 MB',
  sha512: '',
  checksumUrl: 'https://github.com/iamHeroXD/alchemia-desktop/releases/latest/download/latest.yml'
};

async function fetchLatestYml(repo) {
  try {
    const ymlRes = await fetch(`https://github.com/${repo}/releases/latest/download/latest.yml`, {
      headers: { 'User-Agent': 'Alchemia-Web-Counter' }
    });
    if (!ymlRes.ok) return null;
    const text = await ymlRes.text();
    const verMatch = text.match(/^version:\s*([^\s]+)/m);
    const shaMatch = text.match(/^\s*sha512:\s*([^\s]+)/m);
    const pathMatch = text.match(/^path:\s*([^\s]+)/m);
    const sizeMatch = text.match(/^\s*size:\s*(\d+)/m);
    return {
      version: verMatch ? verMatch[1].replace(/^v/, '') : null,
      sha512: shaMatch ? shaMatch[1] : '',
      fileName: pathMatch ? pathMatch[1] : null,
      sizeBytes: sizeMatch ? Number(sizeMatch[1]) : 0
    };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  const repo = 'iamHeroXD/alchemia-desktop';
  let result = { ...cachedStats };

  try {
    const headers = {
      'User-Agent': 'Alchemia-Web-Counter',
      Accept: 'application/vnd.github+json'
    };
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    const [ghRes, ymlData] = await Promise.all([
      fetch(`https://api.github.com/repos/${repo}/releases`, { headers }),
      fetchLatestYml(repo)
    ]);

    if (ymlData?.version) {
      result.version = ymlData.version;
      result.sha512 = ymlData.sha512 || result.sha512;
      const fname = ymlData.fileName || `Alchemia-Setup-${ymlData.version}.exe`;
      result.downloadUrl = `https://github.com/${repo}/releases/download/v${ymlData.version}/${fname}`;
      if (ymlData.sizeBytes > 0) {
        result.sizeMb = `${(ymlData.sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
      }
    }

    if (ghRes.ok) {
      const releases = await ghRes.json();
      if (Array.isArray(releases) && releases.length > 0) {
        let totalDownloads = 0;
        for (const rel of releases) {
          for (const asset of rel.assets || []) {
            if (asset.name && (asset.name.endsWith('.exe') || asset.name.endsWith('.dmg') || asset.name.endsWith('.AppImage'))) {
              totalDownloads += asset.download_count || 0;
            }
          }
        }
        result.count = Math.max(totalDownloads, cachedStats.count);
        const latest = releases[0];
        const tagVer = String(latest.tag_name || '').replace(/^v/, '');
        if (tagVer) result.version = tagVer;
        const exeAsset = (latest.assets || []).find((a) => a.name && a.name.endsWith('.exe'));
        if (exeAsset) {
          result.downloadUrl = exeAsset.browser_download_url || result.downloadUrl;
          result.sizeMb = `${(exeAsset.size / (1024 * 1024)).toFixed(1)} MB`;
        }
      }
    }

    cachedStats = result;
  } catch {
    result = { ...cachedStats };
  }

  if (req.query?.redirect === '1') {
    res.setHeader('Cache-Control', 'no-store');
    res.writeHead(302, { Location: result.downloadUrl });
    res.end();
    return;
  }

  res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=600');
  res.status(200).json(result);
}
