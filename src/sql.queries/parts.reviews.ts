






import type { DB_TConn }                  from './.db';     // import "type" ==> only the declarations, nothing is loaded while the code runs
import { G12_query, G12_transaction }     from './.db';
import { G12_queryMaybe, G12_queryOne }   from './shared';

/*
 * ┌───────────────────────────────────────────────────────┐
 * │  REVIEWS:  what customers think of a part             │
 * └───────────────────────────────────────────────────────┘
 *
 *      everybody           reads the reviews, and the average of the stars
 *      a customer          writes one review for each part, and can change or delete it
 */




// ══════════════════════════════════════════════
// MARK: - Types

export type DB_TReview = {
    customer_id: number;
    first_name:  string;
    last_name:   null | string;
    rating:      number;
    comment:     null | string;
};

export type DB_TRating = {
    review_count: number;
    avg_rating:   null | number;                            // null ==> no reviews yet
};

export type DB_TMyReview = {
    rating:  number;
    comment: null | string;
};




// ══════════════════════════════════════════════
// MARK: - Reading them

export const SQL_REVIEWS: string = `
    SELECT r.customer_id, u.first_name, u.last_name, r.rating, r.comment
    FROM review r
    JOIN users u ON u.user_id = r.customer_id
    WHERE r.component_id = ?
    ORDER BY r.rating DESC, u.first_name
`;

export const SQL_RATING: string = `
    SELECT COUNT(*) AS review_count, AVG(rating) AS avg_rating
    FROM review
    WHERE component_id = ?
`;

export function G12_get_PartReviews   (id: number): Promise<DB_TReview[]>  { return G12_query<DB_TReview>   (SQL_REVIEWS, [id]); }
export function G12_calc_RatingSummary(id: number): Promise<DB_TRating>    { return G12_queryOne<DB_TRating>(SQL_RATING,  [id]); }




// ══════════════════════════════════════════════
// MARK: - The customer's own review

export const SQL_MY_REVIEW: string = `
    SELECT customer_id, rating, comment
    FROM review
    WHERE customer_id = ? AND component_id = ?
`;

export const SQL_REVIEW_INSERT: string = `
    INSERT INTO review (customer_id, component_id, rating, comment)
    VALUES (?, ?, ?, ?)
`;
export const SQL_REVIEW_UPDATE: string = `
    UPDATE review
    SET rating = ?, comment = ?
    WHERE customer_id = ? AND component_id = ?
`;
export const SQL_REVIEW_DELETE: string = `DELETE FROM review WHERE customer_id = ? AND component_id = ?`;

export       function  G12_get_MyReview(customerId: number, componentId: number): Promise<undefined | DB_TMyReview>  { return G12_queryMaybe<DB_TMyReview>(SQL_MY_REVIEW,     [customerId, componentId]); }
export async function G12_delete_Review(customerId: number, componentId: number): Promise<void>                      { await  G12_query                   (SQL_REVIEW_DELETE, [customerId, componentId]); }

/* One review per customer per part: update the row if it's there, otherwise insert it. */
export function G12_save_Review(customerId: number, componentId: number, rating: number, comment: null | string): Promise<void>
{
    async function work(db: DB_TConn): Promise<void>
    {
        const existing: unknown[] = await db.G12_query(SQL_MY_REVIEW, [customerId, componentId]);

        if (existing.length > 0) await db.G12_query(SQL_REVIEW_UPDATE, [rating, comment, customerId, componentId]);
        else                     await db.G12_query(SQL_REVIEW_INSERT, [customerId, componentId, rating, comment]);
    }
    return G12_transaction(work);
}
