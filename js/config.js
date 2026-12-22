/*
 * BUNKER — optional settings for putting the game online.
 *
 * TURN relay: on some uni or office Wi-Fi networks, phones can't connect to each other directly.
 * A TURN server relays the traffic in that case. Free option: create an account at
 * https://www.metered.ca/stun-turn , copy the "urls", "username" and "credential" it gives you,
 * and paste them below. Leave the list empty if everyone can already connect.
 *
 * Example:
 *   turn: [
 *     { urls: "turn:global.relay.metered.ca:80", username: "abc123", credential: "xyz789" },
 *     { urls: "turn:global.relay.metered.ca:443?transport=tcp", username: "abc123", credential: "xyz789" }
 *   ]
 */
window.BUNKER_CONFIG = {
  turn: []
};
