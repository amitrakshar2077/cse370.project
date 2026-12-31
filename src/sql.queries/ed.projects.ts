






import type { DB_TCostRow, DB_TExtraRow }     from './ed.tutorials';    // import "type" ==> only the declarations, nothing is loaded while the code runs
import type { DB_TPartRow }                   from './parts';
import { G12_query }                          from './.db';
import { PART_SELECT }                        from './shared';
import { G12_queryColumn, G12_queryMaybe }    from './shared';
import { G12_queryOne }                       from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  PROJECTS:  things you can build with our parts       │
 * └───────────────────────────────────────────────────────┘
 *
 * Only read here. A project has no owner in the ER diagram, so nobody can change one on the website.
 *
 * `builds` is how many you want to build. All quantities and costs are multiplied by it.
 */




// ══════════════════════════════════════════════
// MARK: - Projects

export type DB_TDifficulty = 'Easy' | 'Medium' | 'Hard';

export type DB_TProjectLink = {
    project_id: number;
    title:      string;
    difficulty: DB_TDifficulty;
};

export type DB_TProjectRow = DB_TProjectLink & {
    part_count: number;
    total_cost: number;
};

export type DB_TProject = DB_TProjectLink & {
    circuit_diagram: null | string;
    based_on:        null | number;
    based_on_title:  null | string;
};

/* The tutorials that feature a project, one row for each part they need. */
export type DB_TTutorialPart = {
    tutorial_id:  number;
    title:        string;
    component_id: null | number;
    name:         null | string;
    quantity:     null | number;
};

/* total_cost is derived in the ER diagram, so it is worked out from today's prices, not stored. */
export const SQL_PROJECTS: string = `
    SELECT p.project_id, p.title, p.difficulty,
           COUNT(rq.component_id) AS part_count,
           COALESCE(SUM(rq.quantity * co.price), 0) AS total_cost
    FROM project p
    LEFT JOIN requires rq  ON rq.project_id = p.project_id
    LEFT JOIN component co ON co.component_id = rq.component_id
    GROUP BY p.project_id, p.title, p.difficulty
    ORDER BY FIELD(p.difficulty, 'Easy', 'Medium', 'Hard'), p.title
`;

export const SQL_PROJECT: string = `
    SELECT p.project_id, p.title, p.difficulty, p.circuit_diagram, p.based_on, b.title AS based_on_title
    FROM project p
    LEFT JOIN project b ON b.project_id = p.based_on
    WHERE p.project_id = ?
`;

export const SQL_PROJECTS_BASED_ON: string = `SELECT project_id, title, difficulty FROM project WHERE based_on = ? ORDER BY title`;
export const SQL_PROJECT_STEPS:     string = `SELECT step FROM project_step WHERE project_id = ? ORDER BY step_no`;

export const SQL_PROJECT_TUTORIALS: string = `
    SELECT t.tutorial_id, t.title, co.component_id, co.name, tc.quantity
    FROM tutorial_featured_in f
    JOIN tutorial t                  ON t.tutorial_id = f.tutorial_id
    LEFT JOIN tutorial_components tc ON tc.tutorial_id = t.tutorial_id
    LEFT JOIN component co           ON co.component_id = tc.component_id
    WHERE f.project_id = ?
    ORDER BY t.title, t.tutorial_id, co.name
`;

export const SQL_PART_PROJECTS: string = `
    SELECT p.project_id, p.title, p.difficulty
    FROM requires rq
    JOIN project p ON p.project_id = rq.project_id
    WHERE rq.component_id = ?
    ORDER BY p.title
`;

export function     G12_get_Projects       ():                    Promise<DB_TProjectRow[]>         { return G12_query<DB_TProjectRow>   (SQL_PROJECTS);                         }
export function     G12_get_Project        (id: number):          Promise<undefined | DB_TProject>  { return G12_queryMaybe<DB_TProject> (SQL_PROJECT,           [id]);          }
export function     G12_get_ProjectsBasedOn(id: number):          Promise<DB_TProjectLink[]>        { return G12_query<DB_TProjectLink>  (SQL_PROJECTS_BASED_ON, [id]);          }
export function     G12_get_ProjectSteps   (id: number):          Promise<string[]>                 { return G12_queryColumn             (SQL_PROJECT_STEPS,     [id], 'step');  }
export function     G12_get_ProjectTutorials(projectId: number):  Promise<DB_TTutorialPart[]>       { return G12_query<DB_TTutorialPart> (SQL_PROJECT_TUTORIALS, [projectId]);   }
export function G12_get_PartProjects       (componentId: number): Promise<DB_TProjectLink[]>        { return G12_query<DB_TProjectLink>  (SQL_PART_PROJECTS,     [componentId]); }




// ══════════════════════════════════════════════
// MARK: - Parts and cost

export type DB_TProjectCostRow = DB_TCostRow & {
    year_ago_cost: number;
};

export type DB_TProjectTotal = {
    total:          number;
    year_ago_total: number;
};

type DB_TExtraTotal = { extra_total: number };

export const SQL_REQUIRED_PARTS: string = `
    ${PART_SELECT}
    JOIN requires rq ON rq.component_id = co.component_id
    WHERE rq.project_id = ?
    ORDER BY co.name
`;

/*
 * What a part cost a year ago is the old price of the first change since then, or today's price if nothing changed.
 * PRICE_HISTORY already saves every change, so this isn't stored again.
 */
export const SQL_PROJECT_COST: string = `
    SELECT co.component_id, co.name, rq.quantity * ? AS quantity, co.price,
           rq.quantity * ? * co.price AS cost,
           rq.quantity * ? * COALESCE((SELECT ph.old_price
                                       FROM price_history ph
                                       WHERE ph.component_id = co.component_id
                                         AND ph.changed_at > CURRENT_TIMESTAMP - INTERVAL 1 YEAR
                                       ORDER BY ph.changed_at
                                       LIMIT 1), co.price) AS year_ago_cost
    FROM requires rq
    JOIN component co ON co.component_id = rq.component_id
    WHERE rq.project_id = ?
    ORDER BY co.name
`;

/* The query above again, without its ORDER BY, and moved 2 spaces to the right. */
export const SQL_PROJECT_TOTAL: string = `
    SELECT COALESCE(SUM(c.cost), 0) AS total, COALESCE(SUM(c.year_ago_cost), 0) AS year_ago_total
    FROM (
      ${SQL_PROJECT_COST.replace('ORDER BY co.name\n', '').replace(/^/gm, '  ')}
    ) AS c
`;

/* A reusable tool is needed once, however many you build. Without a price it is not counted. */
export const SQL_PROJECT_TOOLS: string = `
    SELECT x.item, x.quantity, x.est_price, x.quantity * x.est_price AS est_cost
    FROM (
      SELECT tool AS item, quantity * IF(reusable, 1, ?) AS quantity, est_price
      FROM project_tool
      WHERE project_id = ?
    ) AS x
    ORDER BY x.item
`;

export const SQL_PROJECT_EXTRA_TOTAL: string = `
    SELECT COALESCE(SUM(quantity * IF(reusable, 1, ?) * est_price), 0) AS extra_total
    FROM project_tool
    WHERE project_id = ?
`;

export function G12_get_RequiredParts(projectId: number):                 Promise<DB_TPartRow[]>         { return G12_query<DB_TPartRow>        (SQL_REQUIRED_PARTS, [projectId]);                         }
export function G12_get_ProjectCost  (projectId: number, builds: number): Promise<DB_TProjectCostRow[]>  { return G12_query<DB_TProjectCostRow> (SQL_PROJECT_COST,   [builds, builds, builds, projectId]); }
export function G12_calc_ProjectTotal(projectId: number, builds: number): Promise<DB_TProjectTotal>      { return G12_queryOne<DB_TProjectTotal>(SQL_PROJECT_TOTAL,  [builds, builds, builds, projectId]); }
export function G12_get_ProjectTools (projectId: number, builds: number): Promise<DB_TExtraRow[]>        { return G12_query<DB_TExtraRow>       (SQL_PROJECT_TOOLS,  [builds, projectId]);                 }

export async function G12_calc_ProjectExtraTotal(projectId: number, builds: number): Promise<number>
{
    const row: DB_TExtraTotal = await G12_queryOne<DB_TExtraTotal>(SQL_PROJECT_EXTRA_TOTAL, [builds, projectId]);
    return row.extra_total;
}
