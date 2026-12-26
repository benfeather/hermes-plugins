#!/usr/bin/env bash
# Presses spike buttons in turn in an agent-browser session and prints each result.
# usage: press.sh <button id>...
for key in "$@"; do
  agent-browser --session "${SPIKE_SESSION:-companions38}" eval "(async () => {
    const out = () => document.getElementById('out-$key')?.textContent ?? ''
    document.getElementById('spike-$key').click()
    await new Promise((r) => setTimeout(r, 100))
    for (let i = 0; i < 220 && (out() === '' || out().endsWith('running…')); i++) await new Promise((r) => setTimeout(r, 100))
    return out()
  })()"
done
