type VideoObjectInput = {
  videoId: string;
  name?: string;
  description?: string;
  thumbnailUrl?: string;
};

const youtubeId = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      return url.pathname.split('/').filter(Boolean)[0] || '';
    }
    const queryId = url.searchParams.get('v');
    if (queryId) {
      return queryId;
    }
    const parts = url.pathname.split('/').filter(Boolean);
    const embedIndex = parts.indexOf('embed');
    if (embedIndex >= 0 && parts[embedIndex + 1]) {
      return parts[embedIndex + 1];
    }
    const shortIndex = parts.indexOf('shorts');
    if (shortIndex >= 0 && parts[shortIndex + 1]) {
      return parts[shortIndex + 1];
    }
  } catch {
    return trimmed;
  }

  return trimmed;
};

const absoluteUrl = (value?: string): string | undefined => {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }
  return undefined;
};

export const buildVideoObjectJsonLd = ({
  videoId,
  name,
  description,
  thumbnailUrl,
}: VideoObjectInput): string | null => {
  const id = youtubeId(videoId);
  if (!id) {
    return null;
  }

  const title = name?.trim();
  const summary = description?.trim();
  const thumbnail =
    absoluteUrl(thumbnailUrl) || `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: title || 'Video',
    thumbnailUrl: [thumbnail],
    embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(id)}`,
  };

  if (summary) {
    schema.description = summary;
  }

  return JSON.stringify(schema).replace(/</g, '\\u003c');
};
