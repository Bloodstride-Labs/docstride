import assert from 'node:assert/strict'
import {load} from '@bloodstride-labs/docstride'
const api=await load()
assert.equal(api.write('Hello')[0],80)
import {run} from '@bloodstride-labs/docstride/workflow'
assert.equal(typeof run,'function')
