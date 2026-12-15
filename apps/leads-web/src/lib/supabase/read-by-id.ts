export const idPageSize = 200;

export async function collectById<T extends { id: string }>(
  readPage: (afterId?: string) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
): Promise<T[]> {
  const rows: T[] = [];
  let afterId: string | undefined;

  for (;;) {
    const { data, error } = await readPage(afterId);
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Missing data in paginated response");
    // PostgREST may return fewer rows than requested; stop only at an empty page.
    if (data.length === 0) return rows;

    for (const row of data) {
      if (!row.id || (afterId !== undefined && row.id <= afterId)) {
        throw new Error("Non-increasing ID in paginated response");
      }
      rows.push(row);
      afterId = row.id;
    }
  }
}
