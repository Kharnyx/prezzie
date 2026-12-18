const readyBtn = document.getElementById('ready');
const finishedBtn = document.getElementById('finished');
const yourTurn = document.getElementById('your-turn');

const number = document.getElementById('number');


const apiSubDomain = "prezzie";
const page = `${apiSubDomain}.onrender.com`;
const apiBaseUrl = `https://${page}`;

//let socket = "";
const maxReconnetAttempts = 5;

const wsUrl = `wss://${page}`;
const socket = new WebSocket(wsUrl);

window.connectWebSocket = function () {
    let reconnectAttempts = 0;
    const maxReconnectAttempts = 5;

    socket.onclose = function () {
        if (reconnectAttempts < maxReconnectAttempts) {
            reconnectAttempts++;
            //console.log('WebSocket connection closed, attempting to reconnect...');
            setTimeout(window.connectWebSocket, 3000);
        } else {
            //console.log('Reconnection attempts exhausted');
            location.reload();
        }
    };

    socket.onopen = function () {
        console.log('connected')
        reconnectAttempts = 0;
    };

    socket.onerror = function (error) {
        console.error('WebSocket error:', error);
    };


    socket.onmessage = function (event) {
        msg = JSON.parse(event.data);

        console.log(msg)
        if (msg.type == 'number' && msg.number) {
            readyBtn.classList.add('hidden');
            number.textContent = msg.number;

            if (msg.turn === msg.number) {
                finishedBtn.classList.remove('hidden');
                yourTurn.classList.remove('hidden')
            } else {
                finishedBtn.classList.add('hidden');
                yourTurn.classList.add('hidden');
            }
        } else if (msg.type == 'finished') {
            const elements = document.querySelectorAll('.action-container, .number-container, .button-container');
            console.log(elements)
            for (let el of elements) {
                el.classList.add("hidden");
            }

            document.getElementsByClassName('finished-container')[0].classList.remove('hidden');
        }
    };
};

window.onload = function () {
    window.connectWebSocket();
};

readyBtn.addEventListener('click', () => {
    socket.send(JSON.stringify({
        type: 'ready',
    }));

    readyBtn.classList.add('hidden');
});

finishedBtn.addEventListener('click', () => {
    socket.send(JSON.stringify({
        type: 'finished',
    }));
});
