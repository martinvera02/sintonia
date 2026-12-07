import { test } from 'node:test';
import assert from 'node:assert/strict';
import { humanError, isNetworkError, isAuthExpired } from '../../src/lib/errors.js';
import { passwordScore, MIN_PASSWORD } from '../../src/lib/password.js';

test('humanError traduce los errores de Supabase y de red', () => {
  const cases = {
    'Invalid login credentials': 'Email o contraseña incorrectos.',
    'Email not confirmed': 'confirmado',
    'User already registered': 'Ya existe una cuenta',
    'Password should be at least 8 characters': '8 caracteres',
    'email rate limit exceeded': 'Demasiados intentos',
    'TypeError: Failed to fetch': 'conexión',
    'JWT expired': 'sesión ha caducado',
    'new row violates row-level security policy': 'permiso',
  };
  for (const [input, expected] of Object.entries(cases)) {
    assert.ok(humanError(new Error(input)).includes(expected), `"${input}" → "${humanError(new Error(input))}"`);
  }
});

test('humanError deja pasar los mensajes propios en español y nunca devuelve vacío', () => {
  assert.equal(humanError(new Error('Solo puedes retar a tus matches')), 'Solo puedes retar a tus matches');
  assert.ok(humanError(null).length > 0);
  assert.equal(humanError('Texto directo'), 'Texto directo');
});

test('detecta errores de red y de sesión caducada', () => {
  assert.equal(isNetworkError(new Error('Load failed')), true);
  assert.equal(isNetworkError(new Error('Provincia no válida')), false);
  assert.equal(isAuthExpired(new Error('JWT expired')), true);
  assert.equal(isAuthExpired({ message: 'x', code: 'PGRST301' }), true);
  assert.equal(isAuthExpired(new Error('otra cosa')), false);
});

test('passwordScore: corta, floja, aceptable, buena y muy buena', () => {
  assert.equal(MIN_PASSWORD, 8);
  assert.equal(passwordScore('abc'), 0);
  assert.equal(passwordScore('abcdefgh'), 1);
  assert.equal(passwordScore('abcdefg1'), 1);
  assert.equal(passwordScore('Abcdefgh1'), 2);
  assert.equal(passwordScore('Abcdefgh1!'), 3);
  assert.equal(passwordScore('Sintonia2026!x'), 4);
  assert.ok(passwordScore('a'.repeat(30)) <= 2, 'larga pero sin variedad no es muy buena');
});
