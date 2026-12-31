






import type { DB_TTutorialLink }   from './ed.tutorials';   // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_query }               from './.db';
import { G12_queryMaybe }          from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  EDUCATORS:  users who write tutorials                │
 * └───────────────────────────────────────────────────────┘
 *
 * An educator is a user with a row in EDUCATOR. /account shows them their profile, and the tutorials they wrote.
 * The tutorials themselves are in ed.tutorials.ts
 */




// ══════════════════════════════════════════════
// MARK: - Educators

export type DB_TEducator = {
    bio:       null | string;
    expertise: string;
};

export const SQL_EDUCATOR:           string = `SELECT bio, expertise FROM educator WHERE user_id = ?`;
export const SQL_EDUCATOR_TUTORIALS: string = `SELECT tutorial_id, title FROM tutorial WHERE educator_id = ? ORDER BY title`;

export function G12_get_Educator         (userId: number): Promise<undefined | DB_TEducator>  { return G12_queryMaybe<DB_TEducator>(SQL_EDUCATOR,           [userId]); }
export function G12_get_EducatorTutorials(userId: number): Promise<DB_TTutorialLink[]>        { return G12_query<DB_TTutorialLink> (SQL_EDUCATOR_TUTORIALS, [userId]); }
