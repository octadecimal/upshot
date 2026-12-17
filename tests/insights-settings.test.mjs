import { strict as assert } from 'node:assert';
import test from 'node:test';

import * as insightsPanel from '../assets/work-dashboard/insights-view.js';
import * as settingsPanel from '../assets/work-dashboard/settings-view.js';

test('insights-view.js and settings-view.js load without a DOM and conform to the panel host stub contract', () => {
  for (const [name, mod] of [['insights-view.js', insightsPanel], ['settings-view.js', settingsPanel]]) {
    assert.equal(typeof mod.ready, 'boolean', `${name} must export boolean ready`);
    assert.equal(mod.ready, false, `${name} stub stays ready=false until Slice 6 implements it`);
    assert.equal(typeof mod.mountPanel, 'function', `${name} must export mountPanel`);
    const handle = mod.mountPanel(null, {}, {});
    assert.equal(typeof handle.update, 'function');
    assert.equal(typeof handle.destroy, 'function');
    handle.update({});
    handle.destroy();
  }
});
