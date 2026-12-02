import { describe, expect, it } from 'vitest';
import { SPACE_TEMPLATE_CATALOG } from '@/lib/spaces-api';

describe('SPACES-4: Frontend Space Template Catalog', () => {
  it('defines gaming, community, study, and team presets with expected roles and channels', () => {
    const ids = SPACE_TEMPLATE_CATALOG.map((t) => t.id);
    expect(ids).toEqual(['gaming', 'community', 'study', 'team']);

    const gaming = SPACE_TEMPLATE_CATALOG.find((t) => t.id === 'gaming')!;
    expect(gaming.channels).toContain('#announcements');
    expect(gaming.roles).toContain('@moderator');
    expect(gaming.roles).toContain('@admin');

    const study = SPACE_TEMPLATE_CATALOG.find((t) => t.id === 'study')!;
    expect(study.roles).toContain('@mentor');
  });
});
