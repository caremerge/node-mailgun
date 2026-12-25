'use strict';

const https = require('https');
const assert = require('assert');
const { afterEach, describe, test } = require('node:test');
const { Mailgun } = require('../mailgun');

const SENDER = 'app@example.com';
const RECIPIENTS = ['user@example.com', 'other@example.com'];
const RAW_MIME = 'From: app@example.com\nSubject: Hello\n\nBody text.\r\nSecond line.';

const originalRequest = https.request;

afterEach(function () {
  https.request = originalRequest;
});

function captureRequests() {
  const calls = [];
  https.request = function (options) {
    return {
      on: function () { return this; },
      end: function (body) { calls.push({ options: options, body: body }); }
    };
  };
  return calls;
}

describe('sendRaw', function () {
  test('posts the sender, recipients and MIME body as a messages.eml envelope', function () {
    const calls = captureRequests();
    new Mailgun('placeholder-key').sendRaw(SENDER, RECIPIENTS, RAW_MIME);

    assert.strictEqual(calls.length, 1);
    assert.strictEqual(calls[0].options.method, 'POST');
    assert.strictEqual(calls[0].options.path, '/api/messages.eml');
    assert.strictEqual(
      calls[0].body,
      SENDER + '\n' + RECIPIENTS.join(', ') + '\n\n' + RAW_MIME
    );
  });

  const lineBreaks = {
    'line feed': '\n',
    'carriage return': '\r',
    'CRLF': '\r\n',
    'blank line': '\n\n',
    'vertical tab': '\v',
    'next line': '\x85',
    'line separator': '\u2028'
  };

  Object.keys(lineBreaks).forEach(function (name) {
    const extra = lineBreaks[name] + 'extra@example.org';

    test('rejects a ' + name + ' in the sender', function () {
      const calls = captureRequests();
      assert.throws(function () {
        new Mailgun('placeholder-key').sendRaw(SENDER + extra, RECIPIENTS, RAW_MIME);
      }, /sender contains a line break/);
      assert.strictEqual(calls.length, 0);
    });

    test('rejects a ' + name + ' in a recipient string', function () {
      const calls = captureRequests();
      assert.throws(function () {
        new Mailgun('placeholder-key').sendRaw(SENDER, RECIPIENTS[0] + extra, RAW_MIME);
      }, /recipient contains a line break/);
      assert.strictEqual(calls.length, 0);
    });

    test('rejects a ' + name + ' in one recipient of an array', function () {
      const calls = captureRequests();
      assert.throws(function () {
        new Mailgun('placeholder-key').sendRaw(SENDER, [RECIPIENTS[0], RECIPIENTS[1] + extra], RAW_MIME);
      }, /recipient contains a line break/);
      assert.strictEqual(calls.length, 0);
    });
  });

  test('rejects a recipient object whose text spans lines', function () {
    const calls = captureRequests();
    const multiline = { toString: function () { return 'user@example.com\nextra@example.org'; } };
    assert.throws(function () {
      new Mailgun('placeholder-key').sendRaw(SENDER, [multiline], RAW_MIME);
    }, /recipient contains a line break/);
    assert.strictEqual(calls.length, 0);
  });
});
