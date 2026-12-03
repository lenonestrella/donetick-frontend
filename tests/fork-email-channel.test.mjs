// Fork: Email notifications (see FORK.md).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { URL } from 'node:url'

import { parseSync } from '@swc/core'

import {
  canPickEmail,
  EMAIL_TARGET_TYPE,
  readForkFeatures,
} from '../src/fork/notifications/emailChannel.js'

const response = (ok, body) => ({
  ok,
  json: async () => {
    if (body instanceof Error) throw body
    return body
  },
})

test('email target type matches the backend provider value', () => {
  assert.equal(EMAIL_TARGET_TYPE, '100')
})

test('readForkFeatures returns the server flags', async () => {
  const features = await readForkFeatures(async () =>
    response(true, { emailNotifications: true }),
  )
  assert.deepEqual(features, { emailNotifications: true })
})

test('readForkFeatures treats any failure as all features off', async () => {
  const cases = [
    async () => response(false, { error: 'not found' }),
    async () => response(true, new SyntaxError('bad json')),
    async () => response(true, null),
    async () => {
      throw new Error('offline')
    },
    async () => undefined,
  ]
  for (const request of cases) {
    assert.deepEqual(await readForkFeatures(request), {})
  }
})

test('email is offered only with the flag on and an account email', () => {
  const on = { emailNotifications: true }
  assert.equal(canPickEmail(on, { email: 'a@example.com' }), true)
  assert.equal(canPickEmail(on, { email: '' }), false)
  assert.equal(canPickEmail(on, undefined), false)
  assert.equal(
    canPickEmail({ emailNotifications: false }, { email: 'a@example.com' }),
    false,
  )
  assert.equal(canPickEmail(undefined, { email: 'a@example.com' }), false)
})

test('notification settings screen keeps both email hooks', () => {
  const source = readFileSync(
    new URL(
      '../src/views/Settings/NotificationIntegrationsSettings.jsx',
      import.meta.url,
    ),
  ).toString()
  const ast = parseSync(source, { syntax: 'ecmascript', jsx: true })
  const elements = []
  const walk = (node, parents) => {
    if (!node || typeof node !== 'object') return
    if (node.type === 'JSXElement') {
      elements.push({ name: node.opening.name.value, node, parents })
      parents = [...parents, node.opening.name.value]
    }
    for (const child of Object.values(node)) {
      for (const item of Array.isArray(child) ? child : [child]) {
        walk(item, parents)
      }
    }
  }
  walk(ast, [])

  const option = elements.find(e => e.name === 'EmailChannelOption')
  assert.ok(option, 'EmailChannelOption must be rendered')
  assert.equal(option.parents.at(-1), 'Select', 'it must sit inside the Select')

  const info = elements.find(e => e.name === 'EmailTargetInfo')
  assert.ok(info, 'EmailTargetInfo must be rendered')
  const targetProp = info.node.opening.attributes.find(
    a => a.name?.value === 'target',
  )
  assert.equal(targetProp?.value?.expression?.value, 'target')
})
