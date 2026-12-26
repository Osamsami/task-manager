const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const script = readFileSync(__dirname + '/script.js', 'utf8');

function start(raw, failure) {
    const tasks = [];
    const notices = [];
    const data = { raw, writes: 0 };
    function element() {
        const classes = new Set();
        return {
            children: [], style: {}, value: '',
            classList: { add: x => classes.add(x), contains: x => classes.has(x) },
            appendChild(item) { this.children.push(item); },
            querySelector() { return this.children[0]; },
            addEventListener(name, fn) { this[name] = fn; },
            setAttribute() {}
        };
    }
    const ids = {
        taskInput: element(), addButton: element(), themeToggle: element(),
        taskList: {
            appendChild: item => tasks.push(item),
            before: notice => notices.push(notice),
            querySelectorAll: selector => selector === 'li' ? tasks : tasks.map(t => t.children[0])
        }
    };
    const document = {
        getElementById: id => ids[id], createElement: element,
        querySelector: () => ({ dataset: { filter: 'all' } }),
        querySelectorAll: () => []
    };
    const localStorage = {
        getItem() {
            if (failure === 'read') throw Error('denied');
            return data.raw;
        },
        setItem(key, value) {
            assert.equal(key, 'tasks');
            if (failure === 'write') throw Error('quota');
            data.writes++;
            data.raw = value;
        }
    };
    runInNewContext(script, { document, localStorage });
    ids.taskInput.value = 'New task';
    ids.addButton.click();
    return { data, tasks, notices };
}

for (const value of ['{', 'null', '{}', '[null]', '[{"text":"missing flag"}]']) {
    const { data, tasks, notices } = start(value);
    assert.equal(data.raw, value);
    assert.equal(data.writes, 0);
    assert.equal(notices.length, 1);
    assert.equal(tasks.length, 1);
}
for (const failure of ['read', 'write']) {
    const { data, tasks, notices } = start(null, failure);
    assert.equal(data.writes, 0);
    assert.equal(tasks.length, 1);
    assert.equal(notices.length, 1);
}
const first = start(null);
assert.equal(first.data.writes, 1);
assert.equal(first.notices.length, 0);
const original = { text: 'Saved', completed: true };
const restored = start(JSON.stringify([original]));
assert.deepEqual(JSON.parse(restored.data.raw), [original, { text: 'New task', completed: false }]);
