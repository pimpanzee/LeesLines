import { describe, expect, it } from 'vitest';
import type { Issue } from '../../geometry/index';
import { splitCommonIssues } from '../components/issueGroups';

const a: Issue = { severity: 'info', code: 'POINT_OFF_LANE', message: 'A' };
const b: Issue = { severity: 'warning', code: 'OFF_APPROACH', message: 'B' };

describe('splitCommonIssues', () => {
  it('hoists messages every row shares and keeps the rest per row, dropping none', () => {
    const r = splitCommonIssues([[a], [a, b], [a]]);
    expect(r.common).toEqual([a]);
    expect(r.perRow).toEqual([[], [b], []]);
  });
  it('leaves a single row alone', () => {
    expect(splitCommonIssues([[a]])).toEqual({ common: [], perRow: [[a]] });
  });
});
