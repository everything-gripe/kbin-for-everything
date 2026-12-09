import {
    AutocompleteOptions,
    AutocompleteResult,
    BaseService,
    Comment,
    Everything,
    EverythingData,
    GetGroupOptions,
    GetGroupResult,
    GetNestedCommentsOptions,
    GetNestedCommentsResult,
    GetPostOptions,
    GetPostResult,
    GetPostsOptions,
    GetPostsResult,
    GetUserDetailsOptions,
    GetUserDetailsResult,
    GetUserOptions,
    GetUserResult,
    Post,
    SearchOptions,
    SearchResult,
    SearchType,
    ServiceOptions,
    Unimplemented,
    UserDetail,
} from 'everything-sdk'
import {MbinClientOptions, mbinFetch, resolveApiBase} from './client'
import {
    buildComment,
    buildGroup,
    buildPost,
    buildUser,
    mapCommentSort,
    mapSort,
    nestComments,
    type MapperContext,
} from './mappers'
import type {
    MbinComment,
    MbinContentItem,
    MbinEntry,
    MbinListResponse,
    MbinMagazine,
    MbinUser,
} from './types'
import {
    magazineDisplayName,
    parseThingId,
    splitEntity,
    toMbinMagazineName,
    toMbinUsername,
} from './uri'

const maxQuery = 50

type RequestContext = {
    instance: string
    client: MbinClientOptions
    mapper: MapperContext
}

/**
 * Mbin REST adapter for Everything middleware.
 * Reads map Reddit-shaped IService methods onto `/api/entry*` and `/api/magazine*`.
 * Writes stay on BaseService (Unimplemented) for now.
 */
export default class MbinService extends BaseService {
    /** Public Everything host for permalinks / self urls. */
    readonly serviceDomain =
        process.env.MBIN_SERVICE_DOMAIN || process.env.KBIN_SERVICE_DOMAIN || 'mbin.z.gripe'

    /** Default Mbin instance hostname when group/user omit host. */
    readonly defaultInstance =
        process.env.MBIN_DEFAULT_INSTANCE ||
        process.env.KBIN_DEFAULT_INSTANCE ||
        'kbin.earth'

    override init(options?: ServiceOptions): this {
        super.init(options)
        return this
    }

    private headers(): Record<string, string> {
        return {...((this.options?.headers as Record<string, string>) || {})}
    }

    private ctx(instance?: string): RequestContext {
        const host = (instance || this.defaultInstance).toLowerCase()
        const baseUrl = resolveApiBase(host, this.defaultInstance)
        const client: MbinClientOptions = {
            baseUrl,
            headers: this.headers(),
        }
        const mapper: MapperContext = {
            defaultInstance: this.defaultInstance,
            serviceDomain: this.serviceDomain,
            connectionInstance: host,
        }
        return {instance: host, client, mapper}
    }

    /**
     * Mbin connection host. Federated magazine display names (`lemmy.world:tech`) are
     * NOT Mbin API hosts — those resolve on the default/configured Mbin instance.
     * Only a thing-id host (or env `MBIN_API_BASE` / default instance) selects the API.
     */
    private connectionHost(thingInstance?: string): string {
        return (thingInstance || this.defaultInstance).toLowerCase()
    }

    private async resolveMagazine(
        group: string,
        request: RequestContext,
    ): Promise<MbinMagazine | undefined> {
        const name = toMbinMagazineName(group, this.defaultInstance)
        if (!name) return undefined
        try {
            return await mbinFetch<MbinMagazine>(
                `/api/magazine/name/${encodeURIComponent(name)}`,
                request.client,
            )
        } catch {
            // Fallback: search magazines by query
            const list = await mbinFetch<MbinListResponse<MbinMagazine>>(
                '/api/magazines',
                request.client,
                {q: name.split('@')[0], perPage: 10, p: 1},
            )
            const needle = name.toLowerCase()
            return list.items.find(
                m =>
                    m.name.toLowerCase() === needle ||
                    m.name.toLowerCase().startsWith(needle.split('@')[0]),
            )
        }
    }

    private async resolveUser(
        username: string,
        request: RequestContext,
    ): Promise<MbinUser | undefined> {
        const name = toMbinUsername(username, this.defaultInstance)
        if (!name) return undefined
        try {
            return await mbinFetch<MbinUser>(
                `/api/users/name/${encodeURIComponent(name)}`,
                request.client,
            )
        } catch {
            const {entity} = splitEntity(username)
            const list = await mbinFetch<MbinListResponse<MbinUser>>(
                '/api/users',
                request.client,
                {q: entity, perPage: 10, p: 1},
            )
            const needle = name.toLowerCase().replace(/^@/, '')
            return list.items.find(u => {
                const ap = (u.apId || u.username || '').toLowerCase().replace(/^@/, '')
                return ap === needle || ap.startsWith(entity.toLowerCase())
            })
        }
    }

    override async getGroup({group}: GetGroupOptions): Promise<GetGroupResult> {
        if (!group) return new Unimplemented()
        const request = this.ctx(this.connectionHost())
        const magazine = await this.resolveMagazine(group, request)
        if (!magazine) throw new Error('couldnt_find_community')
        return buildGroup(magazine, request.mapper, group.includes(':') || group.includes('@') ? undefined : group)
    }

    override async getPosts({
        limit,
        page,
        sort,
        secondarySort,
        group,
    }: GetPostsOptions): Promise<GetPostsResult> {
        const perPage = Math.min(Math.max(limit || 25, 1), maxQuery)
        const pageNumber = Number(page || 1)
        const {sort: mbinSort, time} = mapSort(sort, secondarySort)
        const request = this.ctx(this.connectionHost())

        let response: MbinListResponse<MbinEntry>
        if (group) {
            const magazine = await this.resolveMagazine(group, request)
            if (!magazine) throw new Error('couldnt_find_community')
            response = await mbinFetch<MbinListResponse<MbinEntry>>(
                `/api/magazine/${magazine.magazineId}/entries`,
                request.client,
                {sort: mbinSort, time, p: pageNumber, perPage, federation: 'all'},
            )
        } else {
            response = await mbinFetch<MbinListResponse<MbinEntry>>(
                '/api/entries',
                request.client,
                {sort: mbinSort, time, p: pageNumber, perPage, federation: 'all'},
            )
        }

        const posts = response.items.map(entry => buildPost(entry, request.mapper))
        const pagination = response.pagination
        const current = pagination?.currentPage ?? pageNumber
        const maxPage = pagination?.maxPage ?? current

        return Everything.list({
            after: current < maxPage && posts.length ? String(current + 1) : null,
            dist: posts.length,
            children: posts,
            before: current > 1 ? String(current - 1) : null,
        })
    }

    override async getPost({id}: GetPostOptions): Promise<GetPostResult> {
        const parsed = parseThingId(id)
        const request = this.ctx(this.connectionHost(parsed.instance))
        const entry = await mbinFetch<MbinEntry>(
            `/api/entry/${encodeURIComponent(parsed.numericId)}`,
            request.client,
        )
        return buildPost(entry, request.mapper)
    }

    override async getNestedComments({
        ids,
        limit,
        depth,
        sort,
        group,
    }: GetNestedCommentsOptions): Promise<GetNestedCommentsResult> {
        const post = await this.getPost({id: ids.postId, group})
        if (post instanceof Unimplemented) return new Unimplemented()

        const parsed = parseThingId(ids.postId)
        const request = this.ctx(this.connectionHost(parsed.instance))
        const perPage = Math.min(Math.max(limit || 50, 1), maxQuery)
        const commentsResponse = await mbinFetch<MbinListResponse<MbinComment>>(
            `/api/entry/${encodeURIComponent(parsed.numericId)}/comments`,
            request.client,
            {
                sortBy: mapCommentSort(sort),
                p: 1,
                perPage,
                d: depth ?? 5,
            },
        )

        const subreddit =
            (post as {data: {subreddit?: string}}).data.subreddit ||
            (group ? group : 'all')
        const postIdForTree =
            (post as {data: {id?: string}}).data.id || parsed.numericId

        const nested = nestComments(commentsResponse.items, request.mapper, {
            postId: postIdForTree,
            subreddit,
            rootCommentId: ids.commentId,
        })

        return [
            Everything.list({
                dist: 1,
                children: [post],
            }),
            Everything.list({
                children: nested,
            }),
        ]
    }

    override async getUser({username}: GetUserOptions): Promise<GetUserResult> {
        if (!username) return new Unimplemented()
        // Remote AP users are resolved on the configured Mbin instance (not their home host).
        const request = this.ctx(this.connectionHost())
        const user = await this.resolveUser(username, request)
        if (!user) throw new Error('couldnt_find_person')
        return buildUser(user, request.mapper)
    }

    override async getUserDetails({
        limit,
        page,
        sort,
        userDetail,
        username,
    }: GetUserDetailsOptions): Promise<GetUserDetailsResult> {
        if (!username) return new Unimplemented()
        const request = this.ctx(this.connectionHost())
        const user = await this.resolveUser(username, request)
        if (!user) throw new Error('couldnt_find_person')

        const perPage = Math.min(limit || 25, maxQuery)
        const pageNumber = Number(page || 1)
        const userId = user.userId

        switch (userDetail) {
            case UserDetail.Comments: {
                const response = await mbinFetch<MbinListResponse<MbinComment>>(
                    `/api/users/${userId}/comments`,
                    request.client,
                    {p: pageNumber, perPage},
                )
                const children = response.items.map(comment =>
                    buildComment(comment, request.mapper, {
                        postId: String(comment.entryId),
                        subreddit: comment.magazine
                            ? magazineDisplayName(comment.magazine.name, this.defaultInstance)
                            : 'all',
                        depth: 0,
                    }),
                )
                return pageList(children, pageNumber, response.pagination?.maxPage)
            }
            case UserDetail.Submitted: {
                const response = await mbinFetch<MbinListResponse<MbinEntry>>(
                    `/api/users/${userId}/entries`,
                    request.client,
                    {p: pageNumber, perPage},
                )
                const children = response.items.map(entry => buildPost(entry, request.mapper))
                return pageList(children, pageNumber, response.pagination?.maxPage)
            }
            case UserDetail.Overview: {
                const response = await mbinFetch<MbinListResponse<MbinContentItem>>(
                    `/api/users/${userId}/content`,
                    request.client,
                    {p: pageNumber, perPage},
                )
                const children: Array<EverythingData<Post | Comment>> = []
                for (const item of response.items) {
                    if (item.entry) {
                        children.push(buildPost(item.entry, request.mapper))
                    } else if (item.entryComment) {
                        const comment = item.entryComment
                        children.push(
                            buildComment(comment, request.mapper, {
                                postId: String(comment.entryId),
                                subreddit: comment.magazine
                                    ? magazineDisplayName(comment.magazine.name, this.defaultInstance)
                                    : 'all',
                                depth: 0,
                            }),
                        )
                    }
                }
                const primary = (sort || 'new').toLowerCase()
                if (primary === 'old') {
                    children.sort((a, b) => a.data.created_utc - b.data.created_utc)
                } else if (primary === 'top' || primary === 'hot') {
                    children.sort((a, b) => b.data.score - a.data.score)
                } else {
                    children.sort((a, b) => b.data.created_utc - a.data.created_utc)
                }
                return pageList(children, pageNumber, response.pagination?.maxPage)
            }
            default:
                return new Unimplemented()
        }
    }

    override async search({
        group,
        query,
        limit,
        page,
        searchType,
        searchInGroup,
    }: SearchOptions): Promise<SearchResult> {
        if (!query) return new Unimplemented()
        const request = this.ctx(this.connectionHost())
        const perPage = Math.min(Math.max(limit || 25, 1), maxQuery)
        const pageNumber = Number(page || 1)
        const types = Array.isArray(searchType) ? searchType : [searchType]
        const results: EverythingData[] = []

        let magazineId: number | undefined
        if (searchInGroup && group) {
            const magazine = await this.resolveMagazine(group, request)
            magazineId = magazine?.magazineId
        }

        for (const type of types) {
            if (type === SearchType.Post) {
                const response = await mbinFetch<MbinListResponse<MbinEntry>>(
                    '/api/search',
                    request.client,
                    {q: query, p: pageNumber, perPage, type: 'entry', magazineId},
                )
                results.push(...response.items.map(entry => buildPost(entry, request.mapper)))
            } else if (type === SearchType.Group) {
                const response = await mbinFetch<MbinListResponse<MbinMagazine>>(
                    '/api/magazines',
                    request.client,
                    {q: query, p: pageNumber, perPage},
                )
                results.push(...response.items.map(m => buildGroup(m, request.mapper)))
            } else if (type === SearchType.User) {
                const response = await mbinFetch<MbinListResponse<MbinUser>>(
                    '/api/users',
                    request.client,
                    {q: query, p: pageNumber, perPage},
                )
                results.push(...response.items.map(u => buildUser(u, request.mapper)))
            }
        }

        return Everything.list({
            dist: results.length,
            children: results,
            after: results.length ? String(pageNumber + 1) : null,
            before: pageNumber > 1 ? String(pageNumber - 1) : null,
        })
    }

    override async autocomplete({
        query,
        limit,
        exact,
        searchType,
    }: AutocompleteOptions): Promise<AutocompleteResult> {
        if (!query) return new Unimplemented()
        const request = this.ctx(this.connectionHost())
        const perPage = Math.min(Math.max(limit || 10, 1), maxQuery)
        const types = Array.isArray(searchType) ? searchType : [searchType]
        const {entity} = splitEntity(query)
        const needle = entity.toLowerCase()
        const results: EverythingData[] = []

        for (const type of types) {
            if (type === SearchType.Group) {
                const response = await mbinFetch<MbinListResponse<MbinMagazine>>(
                    '/api/magazines',
                    request.client,
                    {q: entity, p: 1, perPage},
                )
                const filtered = response.items.filter(m => {
                    const name = m.name.toLowerCase()
                    const local = name.split('@')[0]
                    return exact ? local === needle || name === needle : local.startsWith(needle) || name.includes(needle)
                })
                results.push(...filtered.map(m => buildGroup(m, request.mapper)))
            } else if (type === SearchType.User) {
                const response = await mbinFetch<MbinListResponse<MbinUser>>(
                    '/api/users',
                    request.client,
                    {q: entity, p: 1, perPage},
                )
                const filtered = response.items.filter(u => {
                    const name = (u.apId || u.username || '').toLowerCase().replace(/^@/, '')
                    const local = name.split('@')[0]
                    return exact ? local === needle || name === needle : local.startsWith(needle) || name.includes(needle)
                })
                results.push(...filtered.map(u => buildUser(u, request.mapper)))
            }
        }

        return Everything.list({
            dist: results.length,
            children: results,
        })
    }
}

/** @deprecated Alias for drop-in replacement of the old Lemmy-based kbin shim. */
export {MbinService as KbinService}

function pageList(
    children: EverythingData[],
    pageNumber: number,
    maxPage?: number,
): GetUserDetailsResult {
    const max = maxPage ?? pageNumber
    return Everything.list({
        after: pageNumber < max && children.length ? String(pageNumber + 1) : null,
        dist: children.length,
        children,
        before: pageNumber > 1 ? String(pageNumber - 1) : null,
    }) as GetUserDetailsResult
}
