/**
 * Everything public URLs use `host:entity`.
 * Mbin/ActivityPub wire forms often use `name@host` or `@user@host`.
 * Accept both on input; emit `host:entity` for non-default instances.
 */

export type ParsedEntity = {
    entity: string
    host?: string
}

/** Split Everything `host:entity` or AP `name@host` / `@user@host` into parts. */
export function splitEntity(value: string): ParsedEntity {
    const trimmed = value.trim()
    if (!trimmed) return {entity: ''}

    // @user@host or user@host
    if (trimmed.includes('@')) {
        const withoutLeading = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed
        const at = withoutLeading.indexOf('@')
        if (at !== -1) {
            return {
                entity: withoutLeading.slice(0, at),
                host: withoutLeading.slice(at + 1) || undefined,
            }
        }
        return {entity: withoutLeading}
    }

    // host:entity — host contains dots; entity is the last colon segment
    const colon = trimmed.lastIndexOf(':')
    if (colon !== -1 && trimmed.includes('.') && colon > trimmed.indexOf('.')) {
        return {
            entity: trimmed.slice(colon + 1),
            host: trimmed.slice(0, colon) || undefined,
        }
    }

    return {entity: trimmed}
}

/** Format for Everything-facing ids / display names. */
export function formatEntity(
    entity: string,
    host: string | undefined,
    defaultInstance: string,
): string {
    if (!host || host.toLowerCase() === defaultInstance.toLowerCase()) {
        return entity
    }
    return `${host}:${entity}`
}

/**
 * Mbin magazine path name: local `random` or federated `technology@lemmy.world`.
 */
export function toMbinMagazineName(group: string, defaultInstance: string): string {
    const {entity, host} = splitEntity(group)
    if (!entity) return ''
    if (!host || host.toLowerCase() === defaultInstance.toLowerCase()) {
        return entity
    }
    return `${entity}@${host}`
}

/**
 * Mbin user path name: local `alice` or federated `@alice@instance`
 * (`/api/users/name/{username}` expects the leading `@` for remote users).
 */
export function toMbinUsername(username: string, defaultInstance: string): string {
    const {entity, host} = splitEntity(username)
    if (!entity) return ''
    if (!host || host.toLowerCase() === defaultInstance.toLowerCase()) {
        return entity
    }
    return `@${entity}@${host}`
}

/** Parse magazine AP name into Everything display form. */
export function magazineDisplayName(
    magazineName: string,
    defaultInstance: string,
): string {
    const {entity, host} = splitEntity(magazineName)
    return formatEntity(entity, host, defaultInstance)
}

/** Parse Mbin user.username / apId into Everything display form. */
export function userDisplayName(
    usernameOrApId: string,
    defaultInstance: string,
): string {
    const {entity, host} = splitEntity(usernameOrApId)
    return formatEntity(entity, host, defaultInstance)
}

export type ParsedThingId = {
    kind: 'post' | 'comment'
    numericId: string
    instance?: string
}

/** Parse Reddit-style fullnames (`t3_123`, `t1_456`) or bare ids with optional host. */
export function parseThingId(id: string, postKind = 't3', commentKind = 't1'): ParsedThingId {
    if (id.startsWith(`${postKind}_`)) {
        const {entity, host} = splitEntity(id.slice(`${postKind}_`.length))
        return {kind: 'post', numericId: entity, instance: host}
    }
    if (id.startsWith(`${commentKind}_`)) {
        const {entity, host} = splitEntity(id.slice(`${commentKind}_`.length))
        return {kind: 'comment', numericId: entity, instance: host}
    }
    const {entity, host} = splitEntity(id)
    return {kind: 'post', numericId: entity, instance: host}
}
