export type MbinClientOptions = {
    baseUrl: string
    headers?: Record<string, string>
}

export class MbinHttpError extends Error {
    readonly status: number
    readonly body: string

    constructor(status: number, body: string, url: string) {
        super(`Mbin HTTP ${status} for ${url}: ${body.slice(0, 200)}`)
        this.status = status
        this.body = body
    }
}

/** Resolve API root: `MBIN_API_BASE` or `https://{instance}`. */
export function resolveApiBase(
    instance: string | undefined,
    defaultInstance: string,
    apiBaseEnv?: string,
): string {
    const fromEnv = (apiBaseEnv ?? process.env.MBIN_API_BASE)?.replace(/\/$/, '')
    if (fromEnv) return fromEnv
    const host = (instance || defaultInstance).toLowerCase()
    return `https://${host}`
}

export async function mbinFetch<T>(
    path: string,
    {baseUrl, headers}: MbinClientOptions,
    query?: Record<string, string | number | boolean | undefined | null>,
): Promise<T> {
    const url = new URL(path.startsWith('http') ? path : `${baseUrl}${path}`)
    if (query) {
        for (const [key, value] of Object.entries(query)) {
            if (value === undefined || value === null || value === '') continue
            url.searchParams.set(key, String(value))
        }
    }

    const response = await fetch(url, {
        headers: {
            accept: 'application/json',
            ...(headers || {}),
        },
    })

    const text = await response.text()
    if (!response.ok) {
        throw new MbinHttpError(response.status, text, url.toString())
    }

    if (!text) return {} as T
    return JSON.parse(text) as T
}
