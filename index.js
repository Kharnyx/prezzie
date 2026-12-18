const http = require('http');
const path = require('path');
const express = require('express');
const { WebSocketServer } = require('ws');

const PORT = 3000;
const app = express();

app.use(express.static(path.join(__dirname, 'public')));

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const clients = new Map();

let availableNumbers = [1, 2, 3, 4, 5];

let turn = 1;
let readyCount = 0;

function sendNumbers() {
    for (const client of wss.clients) {
        if (client.readyState === 1) {
            if (turn > readyCount) {
                const data = JSON.stringify({
                    type: 'finished',
                });
                client.send(data);
            } else {
                const data = JSON.stringify({
                    type: 'number',
                    number: clients.get(client),
                    turn
                });
                client.send(data);
            }
        }
    }
}

function getRandomInt(min, max) {
    min = Math.ceil(min);
    max = Math.floor(max);

    return Math.floor(Math.random() * (max - min + 1)) + min;
}

wss.on('connection', (socket) => {
    console.log('client connected')

    socket.on('message', (rawMsg) => {
        let msg;

        try {
            msg = JSON.parse(rawMsg.toString());
        } catch {
            return;
        }

        console.log(msg);
        if (msg.type == 'ready') {
            if (clients.has(socket)) return;
            if (availableNumbers.length === 0) return;

            readyCount++
            const random = getRandomInt(0, availableNumbers.length - 1);
            const assigned = availableNumbers[random];

            clients.set(socket, assigned);
            availableNumbers.splice(random, 1);

            console.log(clients.get(socket), availableNumbers, random)

            if (availableNumbers.length === 0) {
                sendNumbers();
            }
        } else if (msg.type == 'finished') {
            turn++
            sendNumbers();
        }
    });

    socket.on('close', () => {
        const assigned = clients.get(socket);
        if (assigned !== undefined) {
            availableNumbers.push(assigned);
            clients.delete(socket);
            readyCount = clients.size;
        }
    });
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`Listening on http://127.0.0.1:${PORT}`);
});