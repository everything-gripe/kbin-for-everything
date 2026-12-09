import assert from 'node:assert/strict'
import {describe, it} from 'node:test'
import {
    formatEntity,
    magazineDisplayName,
    parseThingId,
    splitEntity,
    toMbinMagazineName,
    toMbinUsername,
    userDisplayName,
} from '../lib/src/uri.js'

describe('splitEntity', () => {
    it('parses host:entity', () => {
        assert.deepEqual(splitEntity('lemmy.world:technology'), {
            entity: 'technology',
            host: 'lemmy.world',
        })
    })

    it('parses name@host', () => {
        assert.deepEqual(splitEntity('technology@lemmy.world'), {
            entity: 'technology',
            host: 'lemmy.world',
        })
    })

    it('parses @user@host', () => {
        assert.deepEqual(splitEntity('@Beep@feddit.online'), {
            entity: 'Beep',
            host: 'feddit.online',
        })
    })

    it('parses bare local names', () => {
        assert.deepEqual(splitEntity('random'), {entity: 'random'})
    })
})

describe('format helpers', () => {
    it('emits host:entity for non-default instances', () => {
        assert.equal(formatEntity('technology', 'lemmy.world', 'kbin.earth'), 'lemmy.world:technology')
        assert.equal(formatEntity('random', 'kbin.earth', 'kbin.earth'), 'random')
    })

    it('builds Mbin magazine and username path segments', () => {
        assert.equal(toMbinMagazineName('lemmy.world:technology', 'kbin.earth'), 'technology@lemmy.world')
        assert.equal(toMbinMagazineName('random', 'kbin.earth'), 'random')
        assert.equal(toMbinUsername('feddit.online:Beep', 'kbin.earth'), '@Beep@feddit.online')
        assert.equal(toMbinUsername('alice', 'kbin.earth'), 'alice')
    })

    it('normalizes magazine and user display names', () => {
        assert.equal(magazineDisplayName('technology@lemmy.world', 'kbin.earth'), 'lemmy.world:technology')
        assert.equal(userDisplayName('@Beep@feddit.online', 'kbin.earth'), 'feddit.online:Beep')
    })

    it('parses thing ids', () => {
        assert.deepEqual(parseThingId('t3_123'), {kind: 'post', numericId: '123', instance: undefined})
        assert.deepEqual(parseThingId('t1_kbin.earth:9'), {
            kind: 'comment',
            numericId: '9',
            instance: 'kbin.earth',
        })
    })
})
