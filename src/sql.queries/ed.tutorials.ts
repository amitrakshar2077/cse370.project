






import type { DB_TError }         from './shared';          // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TPartRow }       from './parts';
import type { DB_TProjectLink }   from './ed.projects';
import { G12_query }              from './.db';
import { PART_SELECT }            from './shared';
import { G12_queryMaybe }         from './shared';
import { G12_queryOne }           from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  TUTORIALS:  written by educators                     │
 * └───────────────────────────────────────────────────────┘
 *
 * What a tutorial says, the parts it needs, what they cost, and how its educator changes them.
 */




// ══════════════════════════════════════════════
// MARK: - Tutorials

export type DB_TTutorialLink = {
    tutorial_id: number;
    title:       string;
};

export type DB_TTutorialRow = DB_TTutorialLink & {
    video_url:   null | string;
    first_name:  string;
    last_name:   null | string;
    content:     string;
    board:       null | string;                             // the microcontroller it needs
    part_names:  null | string;                             // its other parts, one on each line
    total:       number;
    extra_total: number;
};

export type DB_TTutorial = Omit<DB_TTutorialRow, 'board' | 'part_names' | 'total' | 'extra_total'> & {
    educator_id: number;
    expertise:   string;
};

export const SQL_TUTORIALS: string = `
    SELECT t.tutorial_id, t.title, t.video_url, t.content, u.first_name, u.last_name,
           (SELECT MIN(co.name)
            FROM tutorial_components tc
            JOIN microcontroller m ON m.component_id = tc.component_id
            JOIN component co      ON co.component_id = tc.component_id
            WHERE tc.tutorial_id = t.tutorial_id) AS board,
           (SELECT GROUP_CONCAT(co.name ORDER BY co.price DESC, co.name SEPARATOR '\\n')
            FROM tutorial_components tc
            JOIN component co           ON co.component_id = tc.component_id
            LEFT JOIN microcontroller m ON m.component_id = tc.component_id
            WHERE tc.tutorial_id = t.tutorial_id AND m.component_id IS NULL) AS part_names,
           (SELECT COALESCE(SUM(tc.quantity * co.price), 0)
            FROM tutorial_components tc
            JOIN component co ON co.component_id = tc.component_id
            WHERE tc.tutorial_id = t.tutorial_id) AS total,
           (SELECT COALESCE(SUM(x.quantity * x.est_price), 0)
            FROM tutorial_components_extra x
            WHERE x.tutorial_id = t.tutorial_id) AS extra_total
    FROM tutorial t
    JOIN users u ON u.user_id = t.educator_id
    ORDER BY t.title
`;

export const SQL_TUTORIAL: string = `
    SELECT t.tutorial_id, t.title, t.content, t.video_url, t.educator_id,
           u.first_name, u.last_name, e.expertise
    FROM tutorial t
    JOIN educator e ON e.user_id = t.educator_id
    JOIN users u    ON u.user_id = e.user_id
    WHERE t.tutorial_id = ?
`;

export const SQL_PART_TUTORIALS: string = `
    SELECT t.tutorial_id, t.title
    FROM tutorial_components tc
    JOIN tutorial t ON t.tutorial_id = tc.tutorial_id
    WHERE tc.component_id = ?
    ORDER BY t.title
`;

export function     G12_get_Tutorials():                    Promise<DB_TTutorialRow[]>         { return G12_query<DB_TTutorialRow>  (SQL_TUTORIALS);                     }
export function     G12_get_Tutorial (id: number):          Promise<undefined | DB_TTutorial>  { return G12_queryMaybe<DB_TTutorial>(SQL_TUTORIAL,       [id]);          }
export function G12_get_PartTutorials(componentId: number): Promise<DB_TTutorialLink[]>        { return G12_query<DB_TTutorialLink> (SQL_PART_TUTORIALS, [componentId]); }




// ══════════════════════════════════════════════
// MARK: - Parts and cost

/* One line of a cost table. Never stored: the cost follows today's prices. */
export type DB_TCostRow = {
    component_id: number;
    name:         string;
    quantity:     number;
    price:        number;
    cost:         number;
};

/* Something this shop doesn't sell, with a rough price from other shops. Not in the ER diagram. */
export type DB_TExtraRow = {
    item:      string;
    quantity:  number;
    est_price: null | number;
    est_cost:  null | number;
};

export type DB_TTutorialTotal = {
    total:       number;
    extra_total: number;
};

export const SQL_NEEDED_PARTS: string = `
    ${PART_SELECT}
    JOIN tutorial_components tc ON tc.component_id = co.component_id
    WHERE tc.tutorial_id = ?
    ORDER BY co.name
`;

export const SQL_TUTORIAL_COST: string = `
    SELECT co.component_id, co.name, tc.quantity, co.price,
           tc.quantity * co.price AS cost
    FROM tutorial_components tc
    JOIN component co ON co.component_id = tc.component_id
    WHERE tc.tutorial_id = ?
    ORDER BY co.name
`;

export const SQL_TUTORIAL_EXTRAS: string = `
    SELECT item, quantity, est_price, quantity * est_price AS est_cost
    FROM tutorial_components_extra
    WHERE tutorial_id = ?
    ORDER BY item
`;

export const SQL_TUTORIAL_TOTAL: string = `
    SELECT (SELECT COALESCE(SUM(tc.quantity * co.price), 0)
            FROM tutorial_components tc
            JOIN component co ON co.component_id = tc.component_id
            WHERE tc.tutorial_id = t.tutorial_id) AS total,
           (SELECT COALESCE(SUM(x.quantity * x.est_price), 0)
            FROM tutorial_components_extra x
            WHERE x.tutorial_id = t.tutorial_id) AS extra_total
    FROM tutorial t
    WHERE t.tutorial_id = ?
`;

export function G12_get_NeededParts   (tutorialId: number): Promise<DB_TPartRow[]>      { return G12_query<DB_TPartRow>         (SQL_NEEDED_PARTS,    [tutorialId]); }
export function G12_get_TutorialCost  (tutorialId: number): Promise<DB_TCostRow[]>      { return G12_query<DB_TCostRow>         (SQL_TUTORIAL_COST,   [tutorialId]); }
export function G12_get_TutorialExtras(tutorialId: number): Promise<DB_TExtraRow[]>     { return G12_query<DB_TExtraRow>        (SQL_TUTORIAL_EXTRAS, [tutorialId]); }
export function G12_calc_TutorialTotal(tutorialId: number): Promise<DB_TTutorialTotal>  { return G12_queryOne<DB_TTutorialTotal>(SQL_TUTORIAL_TOTAL,  [tutorialId]); }




// ══════════════════════════════════════════════
// MARK: - Changed by their educator

/* The page checks that the tutorial is the educator's own before it calls any of these. */

/* Run an INSERT, but it's fine if that row is already there, for example after a double click. */
async function G12_insertOnce(sql: string, params: unknown[]): Promise<void>
{
    try {
        await G12_query(sql, params);
    }
    catch (error: unknown) {
        const db_error: DB_TError = error as DB_TError;

        if (db_error.code !== 'ER_DUP_ENTRY') {
            throw error;
        }
    }
}


// ---------------- The video and the parts ----------------
export const SQL_VIDEO_UPDATE:  string = `UPDATE tutorial SET video_url = ? WHERE tutorial_id = ?`;
export const SQL_NEEDED_INSERT: string = `INSERT INTO tutorial_components (tutorial_id, component_id, quantity) VALUES (?, ?, ?)`;
export const SQL_NEEDED_UPDATE: string = `UPDATE tutorial_components SET quantity = ? WHERE tutorial_id = ? AND component_id = ?`;
export const SQL_NEEDED_DELETE: string = `DELETE FROM tutorial_components WHERE tutorial_id = ? AND component_id = ?`;

export async function        G12_set_Video(tutorialId: number, url: null | string):                    Promise<void>  { await G12_query     (SQL_VIDEO_UPDATE,  [url, tutorialId]);                   }
export async function        G12_need_Part(tutorialId: number, componentId: number, quantity: number): Promise<void>  { await G12_insertOnce(SQL_NEEDED_INSERT, [tutorialId, componentId, quantity]); }
export async function       G12_set_Needed(tutorialId: number, componentId: number, quantity: number): Promise<void>  { await G12_query     (SQL_NEEDED_UPDATE, [quantity, tutorialId, componentId]); }
export async function G12_stopNeeding_Part(tutorialId: number, componentId: number):                   Promise<void>  { await G12_query     (SQL_NEEDED_DELETE, [tutorialId, componentId]);           }


// ---------------- Things we don't sell ----------------
/* Adding something that is already on the list changes its quantity and price. */
export const SQL_EXTRA_SAVE: string = `
    INSERT INTO tutorial_components_extra (tutorial_id, item, quantity, est_price) VALUES (?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE quantity = VALUES(quantity), est_price = VALUES(est_price)
`;
export const SQL_EXTRA_DELETE: string = `DELETE FROM tutorial_components_extra WHERE tutorial_id = ? AND item = ?`;

export async function   G12_save_Extra(tutorialId: number, item: string, quantity: number, price: number): Promise<void>  { await G12_query(SQL_EXTRA_SAVE,   [tutorialId, item, quantity, price]); }
export async function G12_remove_Extra(tutorialId: number, item: string):                                  Promise<void>  { await G12_query(SQL_EXTRA_DELETE, [tutorialId, item]);                  }


// ---------------- TUTORIAL_FEATURED_IN: the projects a tutorial is for ----------------
export const SQL_FEATURED_PROJECTS: string = `
    SELECT p.project_id, p.title, p.difficulty
    FROM tutorial_featured_in f
    JOIN project p ON p.project_id = f.project_id
    WHERE f.tutorial_id = ?
    ORDER BY p.title
`;
export const SQL_PROJECT_OPTIONS: string = `SELECT project_id, title, difficulty FROM project ORDER BY title`;
export const SQL_FEATURE_INSERT:  string = `INSERT INTO tutorial_featured_in (tutorial_id, project_id) VALUES (?, ?)`;
export const SQL_FEATURE_DELETE:  string = `DELETE FROM tutorial_featured_in WHERE tutorial_id = ? AND project_id = ?`;

export function G12_get_FeaturedProjects(tutorialId: number): Promise<DB_TProjectLink[]>  { return G12_query<DB_TProjectLink>(SQL_FEATURED_PROJECTS, [tutorialId]); }
export function G12_get_ProjectOptions  ():                   Promise<DB_TProjectLink[]>  { return G12_query<DB_TProjectLink>(SQL_PROJECT_OPTIONS);                 }

export async function G12_feature_Project      (tutorialId: number, projectId: number): Promise<void>  { await G12_insertOnce(SQL_FEATURE_INSERT, [tutorialId, projectId]); }
export async function G12_stopFeaturing_Project(tutorialId: number, projectId: number): Promise<void>  { await G12_query     (SQL_FEATURE_DELETE, [tutorialId, projectId]); }
