const WebSocket = require('ws');
const express = require('express'); // 1. Express जोडा
const app = express();
const PORT = process.env.PORT || 3000; // Render चा Port वापरा

// --- CONFIGURATION (Environment Variables मधून घ्या - सुरक्षिततेसाठी) ---
// GitHub वर कधीही तुमचा खरा API Token टाकू नका. Render च्या Settings मध्ये टाका.
const API_TOKEN = process.env.API_TOKEN || 'TUMCHA_API_TOKEN_ITHE_ASEL_TAR'; 
const SYMBOL = 'R_100';      
const INITIAL_STAKE = 10;    
const MARTINGALE = 2.1;      
const CURRENCY = 'USD';
const DURATION = 1;          

// --- Global Variables ---
const app_id = 1089; 
let ws; // Global WS variable setup for reconnection logic
let isTrading = false;       
let currentStake = INITIAL_STAKE; 
let lastTickPrice = 0;       

// --- Helper for Logs ---
function log(type, message) {
    const time = new Date().toLocaleTimeString();
    console.log(`[${time}] [${type}] ${message}`);
}

// --- Bot Logic Function ---
function startBot() {
    ws = new WebSocket(`wss://ws.binaryws.com/websockets/v3?app_id=${app_id}`);

    ws.on('open', function open() {
        log('CONN', 'Connected to Deriv Server.');
        log('AUTH', 'Authorizing...');
        ws.send(JSON.stringify({ authorize: API_TOKEN }));
    });

    ws.on('message', function incoming(data) {
        const response = JSON.parse(data);

        if (response.msg_type === 'authorize') {
            log('SUCCESS', `Logged in! Balance: ${response.authorize.balance} ${response.authorize.currency}`);
            ws.send(JSON.stringify({ ticks: SYMBOL }));
            ws.send(JSON.stringify({ proposal_open_contract: 1, subscribe: 1 }));
        }

        if (response.error) {
            log('ERROR', `Code: ${response.error.code} | Msg: ${response.error.message}`);
            isTrading = false;
        }

        if (response.msg_type === 'tick') {
            const price = response.tick.quote;
            let contractType = 'CALL';
            if (price < lastTickPrice) {
                contractType = 'PUT';
            }
            lastTickPrice = price;

            if (!isTrading) {
                log('STRATEGY', `Market Price: ${price} | Signal: ${contractType}`);
                placeTrade(contractType);
                isTrading = true;
            }
        }

        if (response.msg_type === 'buy') {
            log('TRADE_OPEN', `Trade Placed! ID: ${response.buy.contract_id} | Stake: $${currentStake}`);
        }

        if (response.msg_type === 'proposal_open_contract') {
            const contract = response.proposal_open_contract;
            if (contract.is_sold && isTrading) {
                const profit = contract.profit;
                if (profit > 0) {
                    log('WIN', `✅ Profit: +$${profit}`);
                    currentStake = INITIAL_STAKE;
                } else {
                    log('LOSS', `❌ Loss: ${profit}`);
                    currentStake = (currentStake * MARTINGALE).toFixed(2);
                    log('MARTINGALE', `Next Stake calculated: $${currentStake}`);
                }
                log('RESET', 'Ready for next trade...');
                isTrading = false; 
            }
        }
    });

    ws.on('close', function close() {
        log('DISCONNECT', 'Server disconnected. Reconnecting in 5 seconds...');
        setTimeout(startBot, 5000); // Auto Reconnect logic
    });

    ws.on('error', (err) => {
        log('ERROR', err.message);
    });
}

function placeTrade(type) {
    const buyReq = {
        "buy": 1,
        "price": currentStake,
        "parameters": {
            "amount": currentStake,
            "basis": "stake",
            "contract_type": type,
            "currency": CURRENCY,
            "duration": DURATION,
            "duration_unit": "t",
            "symbol": SYMBOL
        }
    };
    ws.send(JSON.stringify(buyReq));
}

// --- 2. Dummy Server (Render ला जिवंत ठेवण्यासाठी) ---
app.get('/', (req, res) => {
    res.send('Trading Bot is Running...');
});

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    startBot(); // सर्व्हर सुरू झाल्यावर बोट सुरू करा
});
