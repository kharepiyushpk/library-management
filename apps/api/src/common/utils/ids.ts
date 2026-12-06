import { z } from 'zod';

/** For @Param('id', { schema: idParam }): a malformed id is a 400, not a database error. */
export const idParam = z.uuid();
