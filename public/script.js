const readyBtn = document.getElementById('ready');
const finishedBtn = document.getElementById('finished');
const yourTurn = document.getElementById('your-turn');

const number = document.getElementById('number');

const apiSubDomain = "prezzie";
const page = `${apiSubDomain}.onrender.com`;
const apiBaseUrl = `https://${page}`;

const maxReconnetAttempts = 5;

const wsProtocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
const wsUrl = `${wsProtocol}//${page}`;

let socket;
let num = null;
let currentRound = null;
let reconnectAttempts = 0;
let reconnectTimer = null;

function parseHashState() {
    const raw = window.location.hash.replace(/^#/, '');
    if (!raw) return {};

    if (raw.includes('=')) {
        const params = new URLSearchParams(raw);
        const turnVal = Number.parseInt(params.get('turn'), 10);
        return {
            round: params.get('round') || null,
            number: Number.isNaN(turnVal) ? null : turnVal
        };
    }

    const legacyNum = Number.parseInt(raw.slice(0, 2), 10);
    return {
        round: null,
        number: Number.isNaN(legacyNum) ? null : legacyNum
    };
}

function saveSession(round, assignedNum) {
    if (!round || assignedNum == null) return;
    localStorage.setItem('kringle_round', round);
    localStorage.setItem('number', String(assignedNum));
    history.replaceState(null, '', `#round=${encodeURIComponent(round)}&turn=${assignedNum}`);
}

function clearSession(clearHash = true) {
    num = null;
    localStorage.removeItem('number');
    localStorage.removeItem('kringle_round');
    if (clearHash) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
    }
}

function setTurnUI(activeTurn) {
    if (num == null || typeof activeTurn !== 'number') return;
    if (activeTurn === num) {
        finishedBtn.classList.remove('hidden');
        yourTurn.classList.remove('hidden');
    } else {
        finishedBtn.classList.add('hidden');
        yourTurn.classList.add('hidden');
    }
}

function resetUIForNewRound() {
    number.textContent = '';
    readyBtn.classList.remove('hidden');
    finishedBtn.classList.add('hidden');
    yourTurn.classList.add('hidden');

    const elements = document.querySelectorAll('.action-container, .number-container, .button-container');
    for (const el of elements) {
        el.classList.remove('hidden');
    }
    const finishedContainer = document.getElementsByClassName('finished-container')[0];
    if (finishedContainer) {
        finishedContainer.classList.add('hidden');
    }
}

window.connectWebSocket = function () {
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
        return;
    }

    socket = new WebSocket(wsUrl);

    socket.onclose = function () {
        if (reconnectAttempts < maxReconnetAttempts) {
            reconnectAttempts++;
            console.log(`WebSocket connection closed, attempting to reconnect (${reconnectAttempts}/${maxReconnetAttempts})...`);
            reconnectTimer = setTimeout(window.connectWebSocket, 3000);
        } else {
            console.log('Reconnection attempts exhausted');
            location.reload();
        }
    };

    socket.onopen = function () {
        console.log('connected');
        reconnectAttempts = 0;

        const hashState = parseHashState();
        const savedNum = Number.parseInt(localStorage.getItem('number'), 10);
        const savedRound = localStorage.getItem('kringle_round');

        const candidateNum = (typeof hashState.number === 'number' && !Number.isNaN(hashState.number))
            ? hashState.number
            : savedNum;

        // Check hashState.round first, otherwise fall back to savedRound
        const candidateRound = hashState.round || savedRound;


        if (candidateNum && candidateRound && (!currentRound || candidateRound === currentRound)) {
            num = candidateNum;
            socket.send(JSON.stringify({
                type: 'requestNumber',
                number: candidateNum,
                round: candidateRound
            }));
        } else if (currentRound && candidateRound && candidateRound !== currentRound) {
            clearSession(true);
        }
    };

    socket.onerror = function (error) {
        console.error('WebSocket error:', error);
    };

    socket.onmessage = function (event) {
        let msg;
        try {
            msg = JSON.parse(event.data);
        } catch {
            return;
        }

        console.log('Recieved', msg);

        if (msg.type === 'roundInfo' || msg.type === 'roundReset') {
            const prevRound = currentRound || localStorage.getItem('kringle_round');
            currentRound = msg.round;

            if (msg.type === 'roundReset' || (prevRound && prevRound !== currentRound)) {
                clearSession(true);
                resetUIForNewRound();
            }
        } else if (msg.type === 'initNumber' && msg.number) {
            currentRound = msg.round || currentRound;
            num = Number.parseInt(msg.number, 10);
            number.textContent = num;
            saveSession(currentRound, num);
            readyBtn.classList.add('hidden');
            console.log('recieved number', localStorage.getItem('number'));
        } else if (msg.type === 'requestNumber') {
            if (msg.status === 'success') {
                currentRound = msg.round || currentRound;
                num = Number.parseInt(msg.number ?? num, 10);
                number.textContent = num;
                saveSession(currentRound, num);
                readyBtn.classList.add('hidden');

                if (typeof msg.turn === 'number') {
                    setTurnUI(msg.turn);
                }

                console.log('Successfully restored number', localStorage.getItem('number'));
            } else {
                clearSession(true);
                readyBtn.classList.remove('hidden');
            }
        } else if (msg.type === 'turnUpdate') {
            if (msg.round && currentRound && msg.round !== currentRound) return;
            currentRound = msg.round || currentRound;
            readyBtn.classList.add('hidden');
            setTurnUI(msg.turn);
        } else if (msg.type === 'finished') {
            const elements = document.querySelectorAll('.action-container, .number-container, .button-container');
            console.log(elements);
            for (const el of elements) {
                el.classList.add('hidden');
            }

            const finishedContainer = document.getElementsByClassName('finished-container')[0];
            if (finishedContainer) {
                finishedContainer.classList.remove('hidden');
            }
        }
    };
};

window.onload = function () {
    window.connectWebSocket();
};

readyBtn.addEventListener('click', () => {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({
        type: 'ready'
    }));

    readyBtn.classList.add('hidden');
});

finishedBtn.addEventListener('click', () => {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({
        type: 'finished'
    }));
});
