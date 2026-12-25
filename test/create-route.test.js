'use strict';

const assert = require('node:assert/strict');
const https = require('node:https');
const { test, beforeEach } = require('node:test');

const requests = [];
https.request = function(options) {
  return {
    end(body) { requests.push({ options, body }); }
  };
};

const { Mailgun } = require('../mailgun');

const DESTINATION = 'https://app.example/hooks/inbound';

function createRoute(pattern, destination) {
  new Mailgun('test-api-key').createRoute(pattern, destination);
  assert.equal(requests.length, 1);
  return requests[0];
}

beforeEach(() => {
  requests.length = 0;
});

test('createRoute posts the pattern and destination as route XML', () => {
  const { options, body } = createRoute('match_recipient(".*@app.example")', DESTINATION);
  assert.equal(options.method, 'POST');
  assert.equal(options.path, '/api/routes.xml');
  assert.equal(options.headers['Content-Type'], 'text/xml');
  assert.equal(options.headers['Content-Length'], Buffer.byteLength(body));
  assert.equal(body,
    '<route>' +
      '<pattern>match_recipient(&quot;.*@app.example&quot;)</pattern>' +
      '<destination>https://app.example/hooks/inbound</destination>' +
    '</route>');
});

test('createRoute escapes markup in the pattern', () => {
  const pattern = 'x</pattern><destination>https://other.example/</destination><pattern>';
  const { body } = createRoute(pattern, DESTINATION);
  assert.equal(body,
    '<route>' +
      '<pattern>x&lt;/pattern&gt;&lt;destination&gt;https://other.example/' +
        '&lt;/destination&gt;&lt;pattern&gt;</pattern>' +
      '<destination>https://app.example/hooks/inbound</destination>' +
    '</route>');
});

test('createRoute escapes markup in the destination', () => {
  const destination = DESTINATION + "</destination><destination>https://other.example/?a=1&b='2'";
  const { body } = createRoute('match_recipient("alice@app.example")', destination);
  assert.equal(body,
    '<route>' +
      '<pattern>match_recipient(&quot;alice@app.example&quot;)</pattern>' +
      '<destination>https://app.example/hooks/inbound&lt;/destination&gt;&lt;destination&gt;' +
        'https://other.example/?a=1&amp;b=&apos;2&apos;</destination>' +
    '</route>');
});

test('createRoute escapes ampersands and carriage returns', () => {
  const { body } = createRoute('match_recipient("a&b@app.example")\r\n', DESTINATION);
  assert.match(body, /<pattern>match_recipient\(&quot;a&amp;b@app\.example&quot;\)&#13;\n<\/pattern>/);
});

test('createRoute refuses characters XML cannot carry without sending a request', () => {
  const mailgun = new Mailgun('test-api-key');
  for (const value of ['a\u0000b', 'a\u000bb', 'a\ud800b', 'a\uffffb']) {
    assert.throws(() => mailgun.createRoute(value, DESTINATION), /pattern/);
    assert.throws(() => mailgun.createRoute('match_recipient(".*")', value), /destination/);
  }
  assert.equal(requests.length, 0);
});
