#!/usr/bin/env node
/**
 * Live smoke against a public Mbin instance (default kbin.earth).
 * Set MBIN_API_BASE / MBIN_DEFAULT_INSTANCE to override.
 */
import {createRequire} from 'node:module'

const require = createRequire(import.meta.url)
const MbinService = require('../lib/index.js').default

const service = new MbinService().init()
const base = process.env.MBIN_API_BASE || `https://${service.defaultInstance}`
console.log(`Smoke against ${base}`)

const posts = await service.getPosts({group: '', limit: 2, page: '1', sort: 'hot'})
if (!posts?.data?.children?.length) throw new Error('getPosts returned no children')
console.log(`getPosts: ${posts.data.children.length} posts`)

const first = posts.data.children[0]
const post = await service.getPost({id: first.data.id, group: first.data.subreddit})
if (!post?.data?.title) throw new Error('getPost missing title')
console.log(`getPost: ${post.data.title.slice(0, 60)}`)

const group = await service.getGroup({group: 'random'})
if (!group?.data?.display_name) throw new Error('getGroup failed')
console.log(`getGroup: ${group.data.display_name}`)

const nested = await service.getNestedComments({
    ids: {postId: first.data.id},
    group: first.data.subreddit,
    limit: 10,
    depth: 3,
})
if (!Array.isArray(nested) || nested.length !== 2) throw new Error('getNestedComments shape')
console.log(`getNestedComments: ${nested[1].data.children.length} root comments`)

const magazines = await service.autocomplete({
    query: 'tech',
    limit: 5,
    searchType: 'sr',
})
console.log(`autocomplete magazines: ${magazines.data?.children?.length ?? 0}`)

console.log('Smoke OK')
