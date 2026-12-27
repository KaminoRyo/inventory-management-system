type Defined<T> = { [K in keyof T]?: Exclude<T[K], undefined> }

/** 値が undefined の項目を除く。「変えない」と「空にする（null）」を区別したまま Prisma に渡す */
export const omitUndefined = <T extends object>(value: T): Defined<T> =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Defined<T>
