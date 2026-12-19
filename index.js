const crypto = require('crypto');
const http = require('http');
const path = require('path');
const express = require('express');
const { WebSocketServer } = require('ws');

const PORT = 3000;
const app = express();

app.use(express.static(path.join(__dirname)));
app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const TOTAL_PLAYERS = 5;
const clients = new Map(); // socket -> { assigned, round }
const roundAssignments = new Map(); // roundId -> Map(number -> socket | null)

let availableNumbers = [1, 2, 3, 4, 5];
let turn = 1;
let readyCount = 0;
let roundId = crypto.randomUUID().slice(0, 8);
let gameStarted = false;

function broadcast(payload) {
    const raw = JSON.stringify(payload);
    for (const client of wss.clients) {
        if (client.readyState === 1) {
            client.send(raw);
        }
    }
}

function sendNumbers(init = false) {
    for (const client of wss.clients) {
        if (client.readyState !== 1) continue;
        const clientData = clients.get(client);
        if (!clientData) continue;

        if (turn > readyCount) {
            client.send(JSON.stringify({ type: 'finished', round: roundId }));
        } else if (init) {
            client.send(JSON.stringify({
                type: 'initNumber',
                number: clientData.assigned,
                round: clientData.round
            }));
        } else {
            client.send(JSON.stringify({
                type: 'turnUpdate',
                turn,
                round: roundId
            }));
        }
    }
}

function resetRound() {
    roundId = crypto.randomUUID().slice(0, 8);
    availableNumbers = Array.from({ length: TOTAL_PLAYERS }, (_, i) => i + 1);
    turn = 1;
    readyCount = 0;
    gameStarted = false;
    clients.clear();
    roundAssignments.set(roundId, new Map());
    broadcast({ type: 'roundReset', round: roundId });
}

function getRandomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

roundAssignments.set(roundId, new Map());

wss.on('connection', (socket) => {
    socket.send(JSON.stringify({ type: 'roundInfo', round: roundId, started: gameStarted }));

    socket.on('message', (rawMsg) => {
        let msg;
        try {
            msg = JSON.parse(rawMsg.toString());
        } catch {
            return;
        }

        if (msg.type === 'requestNumber') {
            const num = Number.parseInt(msg.number, 10);
            const isSameRound = msg.round === roundId;
            const roundMap = roundAssignments.get(roundId);

            if (isSameRound && roundMap && roundMap.has(num)) {
                clients.set(socket, { assigned: num, round: roundId });
                roundMap.set(num, socket);

                socket.send(JSON.stringify({
                    type: 'requestNumber',
                    status: 'success',
                    number: num,
                    round: roundId
                }));

                if (gameStarted) {
                    socket.send(JSON.stringify({ type: 'turnUpdate', turn, round: roundId }));
                }
            } else {
                socket.send(JSON.stringify({
                    type: 'requestNumber',
                    status: 'failure',
                    round: roundId
                }));
            }
        } else if (msg.type === 'ready') {
            if (clients.has(socket) || availableNumbers.length === 0 || gameStarted) return;

            const idx = getRandomInt(0, availableNumbers.length - 1);
            const assigned = availableNumbers.splice(idx, 1)[0];

            clients.set(socket, { assigned, round: roundId });
            roundAssignments.get(roundId).set(assigned, socket);
            readyCount += 1;

            if (availableNumbers.length === 0) {
                gameStarted = true;
                sendNumbers(true);
            }
        } else if (msg.type === 'finished') {
            turn += 1;
            sendNumbers(false);
        } else if (msg.type === 'newRound') {
            resetRound();
        }
    });

    socket.on('close', () => {
        const clientData = clients.get(socket);
        clients.delete(socket);

        if (!clientData) return;

        const roundMap = roundAssignments.get(clientData.round);
        if (roundMap && roundMap.get(clientData.assigned) === socket) {
            roundMap.set(clientData.assigned, null);
        }

        // Only return the number to the pool if the game hasn't started yet
        if (!gameStarted && clientData.round === roundId && !availableNumbers.includes(clientData.assigned)) {
            availableNumbers.push(clientData.assigned);
            readyCount = Math.max(0, readyCount - 1);
        }
    });
});

server.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
