const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { ethers } = require('ethers');
const Web3 = require('web3');
const crypto = require('crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

dotenv.config({ path: './.env' });

const app = express();
const port = process.env.PORT || 5000;

// --- MongoDB Setup ---
const MONGO_URI = process.env.MONGO_URI;
if (MONGO_URI) {
    mongoose.connect(MONGO_URI).then(() => console.log("✅ MongoDB connected")).catch(err => console.error(err));
}

const UserSchema = new mongoose.Schema({
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String },
    token: { type: String, unique: true, sparse: true },
    walletAddress: { type: String },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model("User", UserSchema);

const ApplicationSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    userEmail: String,
    applicantAddress: String,
    schemeId: Number,
    schemeName: String,
    status: { type: String, default: 'Pending' }, // Pending, Approved, Disbursed
    appliedAt: { type: Date, default: Date.now },
    txHash: String
});
const Application = mongoose.model("Application", ApplicationSchema);

const EducationSchemeSchema = new mongoose.Schema({
    name: { type: String, required: true },
    description: { type: String, default: "" },
    eligibility: { type: [String], default: [] },
    documents: { type: [String], default: [] },
    benefit: { type: String, default: "" },
    deadline: { type: Date },
    chainSchemeId: { type: Number }
}, { timestamps: true });
const EducationScheme = mongoose.model("EducationScheme", EducationSchemeSchema);

const EducationApplicationSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    userEmail: String,
    applicantAddress: String,
    educationSchemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'EducationScheme' },
    status: { type: String, default: 'Applied' },
    appliedAt: { type: Date, default: Date.now },
    txHash: String
}, { timestamps: true });
const EducationApplication = mongoose.model("EducationApplication", EducationApplicationSchema);

const GovernmentSchemeSchema = new mongoose.Schema({
    name: { type: String, required: true },
    description: { type: String, default: "" },
    eligibility: { type: [String], default: [] },
    documents: { type: [String], default: [] },
    benefit: { type: String, default: "" },
    deadline: { type: Date },
    chainSchemeId: { type: Number }
}, { timestamps: true });
const GovernmentScheme = mongoose.model("GovernmentScheme", GovernmentSchemeSchema);

const DisbursementLogSchema = new mongoose.Schema({
    type: { type: String, enum: ['eth_single','eth_bulk','token_bulk'], required: true },
    schemeId: { type: Number },
    recipients: { type: [String], default: [] },
    amounts: { type: [String], default: [] },
    txHash: { type: String },
    status: { type: String },
    successCount: { type: Number, default: 0 },
    failCount: { type: Number, default: 0 },
    fails: { type: [{ address: String, amount: String, schemeId: Number, reason: String }], default: [] }
}, { timestamps: true });
const DisbursementLog = mongoose.model("DisbursementLog", DisbursementLogSchema);

// --- Blockchain Configuration ---
const RPC_URL = process.env.RPC_URL || "https://eth-sepolia.g.alchemy.com/v2/A0lwY4JVuHJJWvQD9sEyF";
const PRIVATE_KEY = process.env.PRIVATE_KEY;
const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || "0x534cd0E1F43A50020B93A0E8141B4444338Fae9e";
const TOKEN_DISTRIBUTOR_ADDRESS = process.env.TOKEN_DISTRIBUTOR_ADDRESS || null;

const SIMPLE_MODE = String(process.env.SIMPLE_CONTRACT || "").toLowerCase() === "true";
const ABI_SIMPLE = [
    "function owner() view returns (address)",
    "function depositFunds() payable",
    "function addBeneficiary(address,string,string)",
    "function approveBeneficiary(address)",
    "function disburseFunds(address,uint256)",
    "function bulkDistribute(uint256,address[],uint256[]) returns (uint256,uint256)",
    "function setEligibility(address,bool)",
    "function getBeneficiaryDetails(address) view returns (string,string,bool,uint256)",
    "function getContractBalance() view returns (uint256)",
    // Simple schemes & applications
    "function addScheme(string,uint256,uint256)",
    "function applyToScheme(uint256,string)",
    "function updateApplicationStatus(uint256,address,uint8)",
    "function schemeCount() view returns (uint256)",
    "function schemes(uint256) view returns (uint256 id, string name, uint256 budget, uint256 deadline, bool isActive)",
    "function getApplicationsCount(uint256) view returns (uint256)",
    "function getApplication(uint256,uint256) view returns (address applicant, string ipfsHash, uint256 timestamp)",
    "event BeneficiaryAdded(address indexed beneficiaryAddress, string name, string scheme)",
    "event BeneficiaryApproved(address indexed beneficiaryAddress)",
    "event FundsDisbursed(address indexed beneficiaryAddress, uint256 amount, string scheme)",
    "event FundsDeposited(address indexed depositor, uint256 amount)",
    "event SchemeAdded(uint256 indexed id, string name, uint256 budget, uint256 deadline)",
    "event ApplicationCreated(uint256 indexed schemeId, address indexed applicant, string ipfsHash)",
    "event ApplicationStatusUpdated(uint256 indexed schemeId, address indexed applicant, uint8 status)",
    "event EligibilityUpdated(address indexed beneficiary, bool eligible)",
    "event TransferFailed(address indexed beneficiaryAddress, uint256 amount, uint256 indexed schemeId, bytes data)"
];
const ABI_FULL = [
    "function createScheme(string,uint256,uint256,uint256,uint256,uint8)",
    "function depositToScheme(uint256) payable",
    "function registerProfile(string,uint256,uint8,uint256)",
    "function applyForScheme(uint256)",
    "function owner() view returns (address)",
    "function schemeCount() view returns (uint256)",
    "function schemes(uint256) view returns (uint256 id, string name, uint256 budget, uint256 amountPerBeneficiary, uint256 maxIncomeThreshold, uint256 minAge, uint256 maxAge, uint8 genderRequirement, uint256 deadline, bool isActive)",
    "function beneficiaries(address) view returns (string name, uint256 age, uint8 gender, uint256 income, bool isRegistered, uint256 totalReceived)",
    "function getContractBalance() view returns (uint256)",
    "function bulkDistribute(uint256,address[],uint256[]) returns (uint256,uint256)",
    "function setEligibility(address,bool)",
    "function bulkSetEligibility(address[],bool)",
    "function updateApplicationStatus(uint256,address,uint8)",
    "function bulkSetApproved(address[],bool)",
    "function bulkApproveAndDistribute(uint256,address[],uint256[]) returns (uint256,uint256)",
    "event SchemeCreated(uint256 indexed id, string name, uint256 budget)",
    "event FundsDistributed(uint256 indexed schemeId, address indexed beneficiary, uint256 amount)",
    "event FundsDisbursed(address indexed beneficiaryAddress, uint256 amount, string scheme)",
    "event FundsDeposited(address indexed sender, uint256 amount)",
    "event ApplicationStatusUpdated(uint256 indexed schemeId, address indexed applicant, uint8 status)",
    "event EligibilityUpdated(address indexed beneficiary, bool eligible)",
    "event TransferFailed(address indexed beneficiaryAddress, uint256 amount, uint256 indexed schemeId, bytes data)"
];
const ABI = SIMPLE_MODE ? ABI_SIMPLE : ABI_FULL;

let provider, wallet, contract, ethersInitialized = false;
let web3, contractWeb3;
let tokenDistributor, tokenDistributorAbi, erc20Abi;
try {
    provider = new ethers.JsonRpcProvider(RPC_URL);
    let pk = PRIVATE_KEY;
    if (pk && !/^0x[0-9a-fA-F]{64}$/.test(pk)) {
        pk = `0x${pk}`;
    }
    wallet = new ethers.Wallet(pk, provider);
    let abiToUse = ABI;
    try {
        const FundDistributionArtifact = require("./build/contracts/FundDistribution.json");
        abiToUse = FundDistributionArtifact.abi;
    } catch {}
    contract = new ethers.Contract(CONTRACT_ADDRESS, abiToUse, wallet);
    ethersInitialized = true;
    web3 = new Web3(RPC_URL);
    try {
        const FundDistributionArtifact = require("./build/contracts/FundDistribution.json");
        contractWeb3 = new web3.eth.Contract(FundDistributionArtifact.abi, CONTRACT_ADDRESS);
    } catch {}
    try {
        const BulkTokenDistributorArtifact = require("./build/contracts/BulkTokenDistributor.json");
        tokenDistributorAbi = BulkTokenDistributorArtifact.abi;
        if (TOKEN_DISTRIBUTOR_ADDRESS) {
            tokenDistributor = new ethers.Contract(TOKEN_DISTRIBUTOR_ADDRESS, tokenDistributorAbi, wallet);
        }
    } catch {}
    erc20Abi = ["function balanceOf(address) view returns (uint256)", "function decimals() view returns (uint8)"];
} catch (e) { console.error("Ethers init failed", e); }

// --- Admin Configuration ---
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "").toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
const ADMIN_WALLETS_ENV = (process.env.ADMIN_WALLETS || "").toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
const HARDCODED_ADMIN = "0xca24ce91e18f5a4646e25db91c01b7d5f21cf775";
const ADMIN_WALLETS = Array.from(new Set([...ADMIN_WALLETS_ENV, HARDCODED_ADMIN]));
function computeRoleForUser(user) {
    if (!user) return 'user';
    const email = (user.email || '').toLowerCase();
    const walletAddr = (user.walletAddress || '').toLowerCase();
    if ((email && ADMIN_EMAILS.includes(email)) || (walletAddr && ADMIN_WALLETS.includes(walletAddr))) {
        return 'admin';
    }
    return 'user';
}

// --- Middleware ---
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", req.headers.origin);
    res.header("Access-Control-Allow-Credentials", "true");
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization");
    if (req.method === 'OPTIONS') return res.sendStatus(200);
    next();
});
// Basic security headers
app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
});
app.use(express.json());
const sseClients = new Set();
function sseBroadcast(type, payload) {
    const msg = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
        try { res.write(msg); } catch {}
    }
}
let wss;
const wsClients = new Set();
function wsBroadcast(type, payload) {
    const msg = JSON.stringify({ type, payload });
    for (const ws of wsClients) {
        try { ws.send(msg); } catch {}
    }
}
function broadcast(type, payload) {
    sseBroadcast(type, payload);
    wsBroadcast(type, payload);
}
app.get('/api/events', (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();
    sseClients.add(res);
    const ping = setInterval(() => { try { res.write(": ping\n\n"); } catch {} }, 25000);
    req.on("close", () => { clearInterval(ping); sseClients.delete(res); });
});
// Enforce X-Requested-With for state-changing requests
app.use((req, res, next) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
        const h = req.get("X-Requested-With");
        if (!h) {
            return res.status(400).json({ message: "Missing required header" });
        }
    }
    next();
});
// Optional HTTPS enforcement behind proxy/load balancer
app.use((req, res, next) => {
    const enforce = String(process.env.ENFORCE_HTTPS || "").toLowerCase() === "true";
    if (!enforce) return next();
    const xfproto = (req.headers["x-forwarded-proto"] || "").toString().toLowerCase();
    if (xfproto && xfproto !== "https") {
        return res.status(400).json({ message: "HTTPS required" });
    }
    next();
});

// --- Simple Rate Limiter (in-memory) ---
function createRateLimiter({ windowMs = 60_000, max = 60 } = {}) {
    const hits = new Map();
    return (req, res, next) => {
        const key = `${req.ip}:${req.path}`;
        const now = Date.now();
        const windowStart = now - windowMs;
        const arr = hits.get(key) || [];
        const recent = arr.filter(ts => ts > windowStart);
        recent.push(now);
        hits.set(key, recent);
        if (recent.length > max) {
            return res.status(429).json({ message: "Too many requests, please try later" });
        }
        next();
    };
}
const authLimiter = createRateLimiter({ windowMs: 60_000, max: 20 });
const adminLimiter = createRateLimiter({ windowMs: 60_000, max: 100 });
const contractLimiter = createRateLimiter({ windowMs: 60_000, max: 120 });

// Apply limiters to route groups
app.use('/api/auth', authLimiter);
app.use('/api/admin', authenticateToken, adminLimiter);
app.use('/api/contract', (req, res, next) => {
    if (req.method === 'GET') return next();
    return contractLimiter(req, res, next);
});
app.use('/api/apply', contractLimiter);

async function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ message: "Auth required" });
    const token = authHeader.split(' ')[1];
    const user = await User.findOne({ token });
    if (!user) return res.status(403).json({ message: "Invalid token" });
    const role = computeRoleForUser(user);
    if (user.role !== role) {
        user.role = role;
        await user.save();
    }
    req.user = user;
    next();
}

function authorizeAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ message: "Admin access required" });
    }
    next();
}

// --- Auth Routes ---
app.post('/api/auth/register', async (req, res) => {
    try {
        let { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required" });
        }
        email = String(email).trim().toLowerCase();
        if (password.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters" });
        }
        const existing = await User.findOne({ email });
        if (existing) {
            return res.status(409).json({ message: "Email already registered" });
        }
        const passwordHash = await bcrypt.hash(password, 10);
        const role = ADMIN_EMAILS.includes(email) ? 'admin' : 'user';
        await new User({ email, passwordHash, role }).save();
        return res.status(201).json({ message: "Registered" });
    } catch (e) {
        return res.status(500).json({ message: e.message });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        let { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required" });
        }
        email = String(email).trim().toLowerCase();
        const user = await User.findOne({ email });
        if (!user) return res.status(401).json({ message: "Invalid credentials" });
        if (!user.passwordHash) {
            return res.status(400).json({ message: "Password login not set. Use wallet login." });
        }
        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return res.status(401).json({ message: "Invalid credentials" });
        const token = crypto.randomBytes(32).toString('hex');
        user.token = token;
        user.role = computeRoleForUser(user);
        await user.save();
        return res.json({ id: user._id, email: user.email, token, role: user.role });
    } catch (e) {
        return res.status(500).json({ message: e.message });
    }
});

app.post('/api/auth/wallet-login', async (req, res) => {
    const { address, signature } = req.body;
    const recovered = ethers.verifyMessage("Login to E-Fund System", signature);
    if (recovered.toLowerCase() !== address.toLowerCase()) return res.status(401).json({ message: "Failed" });
    let user = await User.findOne({ email: address.toLowerCase() });
    if (!user) user = new User({ email: address.toLowerCase(), walletAddress: address });
    // Ensure walletAddress persists even if user existed previously
    user.walletAddress = address;
    const token = crypto.randomBytes(32).toString('hex');
    user.token = token;
    user.role = computeRoleForUser(user);
    await user.save();
    res.json({ id: user._id, email: user.email, token, role: user.role });
});
app.post('/api/auth/connect-wallet', authenticateToken, async (req, res) => {
    try {
        const { address, signature } = req.body;
        const recovered = ethers.verifyMessage("Connect Wallet to E-Fund", signature);
        if (recovered.toLowerCase() !== String(address || "").toLowerCase()) return res.status(401).json({ message: "Signature mismatch" });
        req.user.walletAddress = address;
        await req.user.save();
        res.json({ ok: true, walletAddress: address });
    } catch (e) {
        res.status(500).json({ message: e.message });
    }
});

app.post('/api/auth/logout', async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader) return res.status(200).json({ message: "Logged out" });
        const token = authHeader.split(' ')[1];
        if (!token) return res.status(200).json({ message: "Logged out" });
        const user = await User.findOne({ token });
        if (user) {
            user.token = undefined;
            await user.save();
        }
        return res.json({ message: "Logged out" });
    } catch (e) {
        return res.status(500).json({ message: e.message });
    }
});

app.get('/api/auth/validate', authenticateToken, (req, res) => {
    res.json({ id: req.user._id, email: req.user.email, role: req.user.role, walletAddress: req.user.walletAddress || null });
});

// --- Contract Routes ---
app.get('/api/contract/stats', async (req, res) => {
    try {
        const userCount = await User.countDocuments();
        if (!ethersInitialized) {
            return res.json({
                contractBalance: "0",
                totalSchemes: SIMPLE_MODE ? 0 : 0,
                totalApprovedBeneficiaries: userCount,
                totalFundsDisbursed: "0"
            });
        }
        const balance = await contract.getContractBalance();
        const count = SIMPLE_MODE ? 0n : await contract.schemeCount();
        res.json({
            contractBalance: ethers.formatEther(balance),
            totalSchemes: SIMPLE_MODE ? 0 : Number(count),
            totalApprovedBeneficiaries: userCount,
            totalFundsDisbursed: "0"
        });
    } catch (e) {
        const userCount = await User.countDocuments();
        return res.json({
            contractBalance: "0",
            totalSchemes: 0,
            totalApprovedBeneficiaries: userCount,
            totalFundsDisbursed: "0"
        });
    }
});

app.get('/api/contract/disbursements', async (req, res) => {
    try {
        if (!ethersInitialized) {
            return res.json([]);
        }
        const filter = contract.filters.FundsDisbursed();
        const events = await contract.queryFilter(filter, -1000);
        const blocks = await Promise.all(events.map(e => provider.getBlock(e.blockNumber)));
        const list = events.map((e, idx) => ({
            beneficiaryAddress: e.args[0],
            amount: ethers.formatEther(e.args[1]),
            scheme: e.args[2],
            timestamp: Number(blocks[idx]?.timestamp || 0),
            hash: e.transactionHash
        }));
        res.json(list);
    } catch (e) { res.json([]); }
});

// Admin: view all applications
app.get('/api/admin/applications', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const apps = await Application.find().sort({ appliedAt: -1 });
        res.json(apps);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/create-scheme', authenticateToken, authorizeAdmin, async (req, res) => {
    const { name, amount, maxIncome, minAge, maxAge, gender } = req.body;
    try {
        if (!ethersInitialized) {
            return res.status(503).json({ message: "Blockchain not configured on server" });
        }
        if (SIMPLE_MODE) {
            return res.status(405).json({ message: "Not supported in simple contract mode" });
        }
        if (!name || typeof name !== "string") return res.status(400).json({ message: "Invalid scheme name" });
        if (!amount || Number(amount) <= 0) return res.status(400).json({ message: "Invalid amount" });
        if (!maxIncome || Number(maxIncome) < 0) return res.status(400).json({ message: "Invalid maxIncome" });
        const minA = Number(minAge), maxA = Number(maxAge);
        if (!Number.isFinite(minA) || !Number.isFinite(maxA) || minA < 0 || maxA < minA) return res.status(400).json({ message: "Invalid age range" });
        const g = Number(gender);
        if (!Number.isFinite(g) || g < 0 || g > 2) return res.status(400).json({ message: "Invalid gender" });
        try {
            const owner = await contract.owner();
            const serverAddr = await wallet.getAddress();
            if (owner.toLowerCase() !== serverAddr.toLowerCase()) {
                return res.status(412).json({ message: "Server wallet is not contract owner. Update PRIVATE_KEY to deployer address." });
            }
        } catch (e) {
            // If owner not available in ABI/network, continue but errors will be caught below
        }
        const tx = await contract.createScheme(name, ethers.parseEther(amount), ethers.parseEther(maxIncome), minAge, maxAge, gender);
        const rc = await tx.wait();
        try {
            const count = await contract.schemeCount();
            const s = await contract.schemes(count);
            sseBroadcast("scheme.created", { id: Number(s.id), name: s.name, budget: ethers.formatEther(s.budget), amount: ethers.formatEther(s.amountPerBeneficiary), maxIncome: ethers.formatEther(s.maxIncomeThreshold), minAge: Number(s.minAge), maxAge: Number(s.maxAge), gender: Number(s.genderRequirement), isActive: Boolean(s.isActive) });
        } catch {}
        res.json({ hash: tx.hash, status: rc.status });
    } catch (e) { 
        const msg = e?.shortMessage || e?.message || "Create scheme failed";
        // Common OZ Ownable revert presents as CALL_EXCEPTION with missing revert data during estimateGas
        if (/owner/i.test(String(msg)) || /CALL_EXCEPTION/i.test(String(msg))) {
            return res.status(403).json({ message: "Only contract owner can create schemes. Ensure backend PRIVATE_KEY matches deployer." });
        }
        res.status(500).json({ message: msg }); 
    }
});

app.get('/api/contract/schemes', async (req, res) => {
    try {
        if (!ethersInitialized) {
            return res.json([]);
        }
        if (SIMPLE_MODE) {
            return res.json([]);
        }
        const count = await contract.schemeCount();
        const list = [];
        for (let i = 1; i <= count; i++) {
            const s = await contract.schemes(i);
            list.push({
                id: Number(s.id),
                name: s.name,
                budget: ethers.formatEther(s.budget),
                amount: ethers.formatEther(s.amountPerBeneficiary),
                maxIncome: ethers.formatEther(s.maxIncomeThreshold),
                minAge: Number(s.minAge),
                maxAge: Number(s.maxAge),
                gender: Number(s.genderRequirement),
                isActive: s.isActive
            });
        }
        res.json(list);
    } catch (e) { res.json([]); }
});

app.get('/api/contract/admin-status', async (req, res) => {
    try {
        if (!ethersInitialized) {
            return res.json({ address: null, balance: null });
        }
        const address = await wallet.getAddress();
        const bal = await provider.getBalance(address);
        return res.json({ address, balance: ethers.formatEther(bal) });
    } catch (e) {
        return res.status(500).json({ message: e.message });
    }
});
app.get('/api/contract/meta', async (req, res) => {
    try {
        if (!ethersInitialized) {
            return res.json({ contractAddress: null, chainId: null });
        }
        const net = await provider.getNetwork();
        return res.json({ contractAddress: CONTRACT_ADDRESS, chainId: Number(net.chainId) });
    } catch (e) {
        return res.status(500).json({ message: e.message });
    }
});
// Diagnostics for admin troubleshooting
app.get('/api/diagnostics', async (req, res) => {
    try {
        const diag = {
            ethersInitialized,
            contractAddress: CONTRACT_ADDRESS || null,
            networkChainId: null,
            serverWallet: null,
            contractOwner: null,
            ownerMatches: null,
            adminEmailsCount: ADMIN_EMAILS.length,
            adminWalletsCount: ADMIN_WALLETS.length
        };
        if (ethersInitialized) {
            try {
                const net = await provider.getNetwork();
                diag.networkChainId = Number(net.chainId);
            } catch {}
            try {
                const serverAddr = await wallet.getAddress();
                diag.serverWallet = serverAddr;
            } catch {}
            try {
                const owner = await contract.owner();
                diag.contractOwner = owner;
                if (diag.serverWallet) {
                    diag.ownerMatches = owner.toLowerCase() === diag.serverWallet.toLowerCase();
                }
            } catch {}
        }
        res.json(diag);
    } catch (e) {
        res.status(500).json({ message: e.message });
    }
});

// --- New Simple REST Endpoints (Sepolia) ---
// Add Scheme via admin-signed tx using server PRIVATE_KEY
app.post('/api/scheme', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized || SIMPLE_MODE !== true) {
            return res.status(405).json({ message: "Unsupported in current contract mode" });
        }
        const { name, budget, deadline } = req.body;
        if (!name || typeof name !== 'string') return res.status(400).json({ message: "Invalid name" });
        const b = BigInt(budget);
        const d = Number(deadline);
        if (b <= 0n) return res.status(400).json({ message: "Budget must be > 0" });
        if (!Number.isFinite(d) || d <= Math.floor(Date.now()/1000)) return res.status(400).json({ message: "Deadline must be in future (unix seconds)" });
        const addr = await wallet.getAddress();
        const gasEstimate = await contract.estimateGas.addScheme(name, b, d).catch(() => 250000n);
        const fee = await provider.getFeeData();
        const tx = await contract.addScheme(name, b, d, {
            gasLimit: gasEstimate,
            maxFeePerGas: fee.maxFeePerGas,
            maxPriorityFeePerGas: fee.maxPriorityFeePerGas
        });
        const receipt = await tx.wait();
        return res.json({ hash: tx.hash, status: receipt.status, blockNumber: receipt.blockNumber });
    } catch (e) {
        const msg = e?.shortMessage || e?.message || "Add scheme failed";
        if (/insufficient funds/i.test(String(msg))) {
            return res.status(402).json({ message: "Insufficient funds for gas. Fund the admin wallet with Sepolia ETH." });
        }
        if (/nonce/i.test(String(msg))) {
            return res.status(409).json({ message: "Nonce conflict detected. Please retry later." });
        }
        return res.status(500).json({ message: msg });
    }
});

// Apply to Scheme - expects beneficiary to send directly from MetaMask; alternatively accept signedTx
app.post('/api/apply', authenticateToken, async (req, res) => {
    try {
        if (!ethersInitialized) {
            return res.status(503).json({ message: "Blockchain not configured on server" });
        }
        const { signedTx, schemeId, ipfsHash, from } = req.body;
        if (signedTx) {
            const r = await provider.sendTransaction(signedTx);
            const rec = await r.wait();
            return res.json({ hash: r.hash, status: rec.status });
        }
        if (!from || typeof from !== 'string') return res.status(400).json({ message: "Missing from address or signedTx" });
        if (!req.user?.walletAddress || req.user.walletAddress.toLowerCase() !== String(from).toLowerCase()) return res.status(403).json({ message: "Connect your wallet to your account" });
        if (!Number.isFinite(Number(schemeId))) return res.status(400).json({ message: "Invalid schemeId" });
        const iface = new ethers.Interface(ABI);
        let data;
        if (SIMPLE_MODE) {
            if (!ipfsHash || typeof ipfsHash !== 'string') return res.status(400).json({ message: "Invalid ipfsHash" });
            const h = String(ipfsHash);
            if (!/^ipfs:\/\//i.test(h) || h.length > 100) return res.status(400).json({ message: "Invalid ipfsHash format" });
            data = iface.encodeFunctionData("applyToScheme", [Number(schemeId), h]);
        } else {
            data = iface.encodeFunctionData("applyForScheme", [Number(schemeId)]);
        }
        const gasPrice = await provider.getFeeData();
        const nonce = await provider.getTransactionCount(from);
        const txReq = {
            to: CONTRACT_ADDRESS,
            data,
            nonce,
            gasLimit: 250000n,
            maxFeePerGas: gasPrice.maxFeePerGas,
            maxPriorityFeePerGas: gasPrice.maxPriorityFeePerGas,
            chainId: 11155111,
            type: 2
        };
        return res.status(402).json({ message: "User must sign transaction", txRequest: txReq });
    } catch (e) {
        const msg = e?.shortMessage || e?.message || "Apply failed";
        return res.status(500).json({ message: msg });
    }
});

// Read on-chain schemes (simple mode)
app.get('/api/schemes', async (req, res) => {
    try {
        if (!ethersInitialized || SIMPLE_MODE !== true) {
            return res.status(200).json([]);
        }
        const count = await contract.schemeCount();
        const list = [];
        for (let i = 1; i <= Number(count); i++) {
            const s = await contract.schemes(i);
            list.push({
                id: Number(s.id),
                name: s.name,
                budget: s.budget.toString(),
                deadline: Number(s.deadline),
                isActive: s.isActive
            });
        }
        return res.json(list);
    } catch (e) {
        return res.json([]);
    }
});
app.post('/api/contract/register-profile', authenticateToken, async (req, res) => {
    const { name, age, gender, income } = req.body;
    try {
        if (!ethersInitialized) {
            return res.status(503).json({ message: "Blockchain not configured on server" });
        }
        if (SIMPLE_MODE) {
            return res.status(405).json({ message: "Not supported in simple contract mode" });
        }
        const tx = await contract.registerProfile(name, age, gender, ethers.parseEther(income));
        await tx.wait();
        res.json({ hash: tx.hash });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/apply-scheme', authenticateToken, async (req, res) => {
    const { schemeId } = req.body;
    try {
        if (!ethersInitialized) {
            return res.status(503).json({ message: "Blockchain not configured on server" });
        }
        if (SIMPLE_MODE) {
            return res.status(405).json({ message: "Not supported in simple contract mode" });
        }
        const s = await contract.schemes(schemeId);
        const tx = await contract.applyForScheme(schemeId);
        await tx.wait();
        
        // Save application to DB
        await new Application({
            userId: req.user._id,
            userEmail: req.user.email,
            applicantAddress: req.user.walletAddress || null,
            schemeId,
            schemeName: s.name,
            txHash: tx.hash
        }).save();

        res.json({ hash: tx.hash });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Record an application that was executed client-side with wallet signer
app.post('/api/applications/record', authenticateToken, async (req, res) => {
    const { schemeId, txHash } = req.body;
    try {
        let schemeName = "";
        if (ethersInitialized) {
            const s = await contract.schemes(schemeId);
            schemeName = s.name;
        }
        await new Application({
            userId: req.user._id,
            userEmail: req.user.email,
            applicantAddress: req.user.walletAddress || null,
            schemeId,
            schemeName,
            txHash
        }).save();
        sseBroadcast("application.created", { userId: String(req.user._id), schemeId: Number(schemeId), txHash });
        res.json({ ok: true });
    } catch (e) {
        res.status(500).json({ message: e.message });
    }
});

app.get('/api/contract/my-applications', authenticateToken, async (req, res) => {
    try {
        const apps = await Application.find({ userId: req.user._id }).sort({ appliedAt: -1 });
        res.json(apps);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Admin route to see all applications
app.get('/api/admin/applications', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const apps = await Application.find().sort({ appliedAt: -1 });
        res.json(apps);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Admin route to see all users (beneficiaries)
app.get('/api/admin/beneficiaries', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const users = await User.find({}, 'email walletAddress createdAt').sort({ createdAt: -1 });
        res.json(users);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Authenticated users: view beneficiaries list (limited fields)
app.get('/api/beneficiaries', authenticateToken, async (req, res) => {
    try {
        const users = await User.find({}, 'email walletAddress createdAt').sort({ createdAt: -1 });
        res.json(users);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Admin route to list users with roles
app.get('/api/admin/users', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const users = await User.find({}, 'email walletAddress role createdAt').sort({ createdAt: -1 });
        res.json(users);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/approve-beneficiary', authenticateToken, authorizeAdmin, async (req, res) => {
    const { applicationId } = req.body;
    try {
        if (applicationId) {
            await Application.findByIdAndUpdate(applicationId, { status: 'Approved' });
            const appDoc = await Application.findById(applicationId);
            if (appDoc && appDoc.applicantAddress && ethersInitialized) {
                if (!SIMPLE_MODE) {
                    const owner = await contract.owner();
                    const serverAddr = await wallet.getAddress();
                    if (owner.toLowerCase() === serverAddr.toLowerCase()) {
                        await contract.approveBeneficiary(appDoc.applicantAddress);
                        const s = await contract.schemes(appDoc.schemeId);
                        const amt = s.amountPerBeneficiary;
                        const tx = await contract.disburseFunds(appDoc.applicantAddress, amt);
                        await tx.wait();
                        await Application.findByIdAndUpdate(applicationId, { status: 'Disbursed' });
                        sseBroadcast("application.updated", { id: String(applicationId), status: "Disbursed" });
                    }
                }
            }
            sseBroadcast("application.updated", { id: String(applicationId), status: "Approved" });
        }
        return res.json({ ok: true });
    } catch (e) { res.status(500).json({ message: e.message }); }
});
app.post('/api/admin/applications/approve', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const { ids } = req.body || {};
        if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ message: "No application ids" });
        for (const id of ids) {
            await Application.findByIdAndUpdate(id, { status: 'Approved' });
            const appDoc = await Application.findById(id);
            if (appDoc && appDoc.applicantAddress && ethersInitialized) {
                if (!SIMPLE_MODE) {
                    const owner = await contract.owner();
                    const serverAddr = await wallet.getAddress();
                    if (owner.toLowerCase() === serverAddr.toLowerCase()) {
                        await contract.approveBeneficiary(appDoc.applicantAddress);
                        const s = await contract.schemes(appDoc.schemeId);
                        const amt = s.amountPerBeneficiary;
                        const tx = await contract.disburseFunds(appDoc.applicantAddress, amt);
                        await tx.wait();
                        await Application.findByIdAndUpdate(id, { status: 'Disbursed' });
                        sseBroadcast("application.updated", { id: String(id), status: "Disbursed" });
                    }
                }
            }
            sseBroadcast("application.updated", { id: String(id), status: "Approved" });
        }
        res.json({ ok: true });
    } catch (e) { res.status(500).json({ message: e.message }); }
});
app.post('/api/admin/applications/reject', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const { ids } = req.body || {};
        if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ message: "No application ids" });
        for (const id of ids) {
            await Application.findByIdAndUpdate(id, { status: 'Rejected' });
            sseBroadcast("application.updated", { id: String(id), status: "Rejected" });
        }
        res.json({ ok: true });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/deposit', authenticateToken, authorizeAdmin, async (req, res) => {
    const { schemeId, amount } = req.body;
    try {
        if (!ethersInitialized) {
            return res.status(503).json({ message: "Blockchain not configured on server" });
        }
        let tx;
        if (SIMPLE_MODE) {
            tx = await contract.depositFunds({ value: ethers.parseEther(amount) });
        } else {
            tx = await contract.depositToScheme(schemeId, { value: ethers.parseEther(amount) });
        }
        await tx.wait();
        res.json({ hash: tx.hash });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/contract/beneficiary/:address', async (req, res) => {
    try {
        if (!ethersInitialized) {
            return res.status(404).json({ message: "Not found" });
        }
        if (SIMPLE_MODE) {
            const [name, scheme, isApproved, totalReceived] = await contract.getBeneficiaryDetails(req.params.address);
            if (!name) return res.status(404).json({ message: "Not found" });
            res.json({
                name,
                scheme,
                approved: Boolean(isApproved),
                totalReceived: ethers.formatEther(totalReceived)
            });
        } else {
            const b = await contract.beneficiaries(req.params.address);
            if (!b.isRegistered) return res.status(404).json({ message: "Not found" });
            res.json({
                name: b.name,
                age: Number(b.age),
                gender: Number(b.gender),
                income: ethers.formatEther(b.income),
                totalReceived: ethers.formatEther(b.totalReceived),
                approved: true
            });
        }
    } catch (e) { res.status(500).json({ message: e.message }); }
});

// Simple contract owner functions
app.post('/api/contract/add-beneficiary', authenticateToken, authorizeAdmin, async (req, res) => {
    const { address, name, scheme } = req.body;
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        if (!/^0x[a-fA-F0-9]{40}$/.test(String(address))) return res.status(400).json({ message: "Invalid address" });
        if (!name || !scheme) return res.status(400).json({ message: "Missing data" });
        const owner = await contract.owner();
        const serverAddr = await wallet.getAddress();
        if (owner.toLowerCase() !== serverAddr.toLowerCase()) return res.status(403).json({ message: "Only owner can add beneficiary" });
        try {
            const fn = contract.getFunction("addBeneficiary");
            await fn.staticCall(address, String(name), String(scheme));
        } catch (preErr) {
            const msg = (preErr && preErr.message) || "Preflight failed";
            return res.status(400).json({ message: msg });
        }
        const tx = await contract.addBeneficiary(address, String(name), String(scheme));
        await tx.wait();
        res.json({ hash: tx.hash });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/approve-beneficiary-chain', authenticateToken, authorizeAdmin, async (req, res) => {
    const { address } = req.body;
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        if (!/^0x[a-fA-F0-9]{40}$/.test(String(address))) return res.status(400).json({ message: "Invalid address" });
        const owner = await contract.owner();
        const serverAddr = await wallet.getAddress();
        if (owner.toLowerCase() !== serverAddr.toLowerCase()) return res.status(403).json({ message: "Only owner can approve beneficiary" });
        try {
            const fn = contract.getFunction("approveBeneficiary");
            await fn.staticCall(address);
        } catch (preErr) {
            const msg = (preErr && preErr.message) || "Preflight failed";
            return res.status(400).json({ message: msg });
        }
        const tx = await contract.approveBeneficiary(address);
        await tx.wait();
        res.json({ hash: tx.hash });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/disburse', authenticateToken, authorizeAdmin, async (req, res) => {
    const { address, amount, schemeId } = req.body;
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        if (!/^0x[a-fA-F0-9]{40}$/.test(String(address))) return res.status(400).json({ message: "Invalid address" });
        try { contract.getFunction("disburseFunds"); } catch { return res.status(405).json({ message: "Not supported by current contract" }); }
        const owner = await contract.owner();
        const serverAddr = await wallet.getAddress();
        if (owner.toLowerCase() !== serverAddr.toLowerCase()) return res.status(403).json({ message: `Only owner can disburse. owner=${owner} server=${serverAddr}` });
        // Ensure approval and eligibility
        try {
            const app = await contract.approved(address);
            if (!app) return res.status(400).json({ message: "Beneficiary not approved" });
            const el = await contract.eligible(address);
            if (!el) {
                const txEl = await contract.setEligibility(address, true);
                await txEl.wait();
            }
        } catch {}
        let amtWei = null;
        if (amount) {
            if (Number(String(amount)) <= 0) return res.status(400).json({ message: "Invalid amount" });
            amtWei = ethers.parseEther(String(amount));
        } else if (Number.isFinite(Number(schemeId))) {
            const s = await contract.schemes(schemeId);
            amtWei = s.amountPerBeneficiary;
        } else {
            return res.status(400).json({ message: "Missing amount or schemeId" });
        }
        const bal = await contract.getContractBalance();
        if (bal < amtWei) return res.status(400).json({ message: "Insufficient contract balance" });
        const tx = await contract.disburseFunds(address, amtWei);
        const rc = await tx.wait();
        broadcast("tx.status", { hash: tx.hash, status: rc.status });
        try {
            await new DisbursementLog({
                type: 'eth_single',
                schemeId: Number(schemeId || 0),
                recipients: [address],
                amounts: [String(amount || ethers.formatEther(amtWei))],
                txHash: tx.hash,
                status: rc.status === 1 ? 'success' : 'failed',
                successCount: rc.status === 1 ? 1 : 0,
                failCount: rc.status === 1 ? 0 : 1
            }).save();
        } catch {}
        res.json({ hash: tx.hash, status: rc.status });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/bulk-disburse', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const { recipients, amounts, schemeId, strict, autoApprove, autoEligibility } = req.body || {};
        if (!Array.isArray(recipients) || !Array.isArray(amounts)) return res.status(400).json({ message: "Invalid payload" });
        if (recipients.length === 0 || recipients.length !== amounts.length) return res.status(400).json({ message: "Array length mismatch" });
        if (recipients.length > 250) return res.status(400).json({ message: "Too many beneficiaries (max 250)" });
        for (const a of recipients) {
            if (!/^0x[a-fA-F0-9]{40}$/.test(String(a))) return res.status(400).json({ message: "Invalid address in list" });
        }
        const parsed = [];
        for (const amt of amounts) {
            const n = Number(String(amt));
            if (!Number.isFinite(n) || n <= 0) return res.status(400).json({ message: "Invalid amount in list" });
            parsed.push(ethers.parseEther(String(amt)));
        }
        const owner = await contract.owner();
        const serverAddr = await wallet.getAddress();
        if (owner.toLowerCase() !== serverAddr.toLowerCase()) return res.status(403).json({ message: `Only owner can disburse. owner=${owner} server=${serverAddr}` });
        if (autoEligibility === true) {
            const txE = await contract.bulkSetEligibility(recipients, true);
            await txE.wait();
        }
        if (autoApprove === true) {
            const txA = await contract.bulkSetApproved(recipients, true);
            await txA.wait();
        }
        const id = BigInt(Number(schemeId || 0));
        if (strict) {
            const total = parsed.reduce((acc, v) => acc + v, 0n);
            const bal = await contract.getContractBalance();
            if (bal < total) return res.status(400).json({ message: "Insufficient balance for strict bulk" });
        }
        let fn;
        try { fn = contract.getFunction("bulkDistribute"); } catch { return res.status(405).json({ message: "Not supported by current contract" }); }
        try { await fn.staticCall(id, recipients, parsed); } catch (preErr) {
            const msg = (preErr && preErr.message) || "Bulk preflight failed";
            try {
                await new DisbursementLog({
                    type: 'eth_bulk',
                    schemeId: Number(schemeId || 0),
                    recipients,
                    amounts: amounts.map(String),
                    status: 'preflight_failed',
                    failCount: recipients.length
                }).save();
            } catch {}
            return res.status(400).json({ message: msg });
        }
        const tx = await contract.bulkDistribute(id, recipients, parsed);
        const rc = await tx.wait();
        broadcast("tx.status", { hash: tx.hash, status: rc.status });
        let failEvents = [];
        try {
            let iface;
            try {
                const FundDistributionArtifact = require("./build/contracts/FundDistribution.json");
                iface = new ethers.Interface(FundDistributionArtifact.abi);
            } catch {
                iface = new ethers.Interface(ABI);
            }
            const receipt = await provider.getTransactionReceipt(tx.hash);
            const logs = receipt.logs || [];
            for (const log of logs) {
                try {
                    const parsedLog = iface.parseLog({ topics: log.topics, data: log.data });
                    if (parsedLog?.name === 'TransferFailed') {
                        const addr = parsedLog.args[0];
                        const amtStr = ethers.formatEther(parsedLog.args[1]);
                        const sch = Number(parsedLog.args[2]);
                        failEvents.push({ address: addr, amount: amtStr, schemeId: sch, reason: "" });
                    }
                } catch {}
            }
        } catch {}
        const failCount = failEvents.length;
        const successCount = recipients.length - failCount;
        broadcast("bulk.result", { hash: tx.hash, successCount, failCount });
        try {
            await new DisbursementLog({
                type: 'eth_bulk',
                schemeId: Number(schemeId || 0),
                recipients,
                amounts: amounts.map(String),
                txHash: tx.hash,
                status: rc.status === 1 ? 'success' : 'failed',
                successCount,
                failCount,
                fails: failEvents
            }).save();
        } catch {}
        res.json({ hash: tx.hash, status: rc.status, successCount, failCount });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/bulk-approve', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const { recipients, status } = req.body || {};
        if (!Array.isArray(recipients) || recipients.length === 0 || recipients.length > 250) return res.status(400).json({ message: "Invalid recipients list" });
        for (const a of recipients) {
            if (!/^0x[a-fA-F0-9]{40}$/.test(String(a))) return res.status(400).json({ message: "Invalid address in list" });
        }
        const owner = await contract.owner();
        const serverAddr = await wallet.getAddress();
        if (owner.toLowerCase() !== serverAddr.toLowerCase()) return res.status(403).json({ message: "Only owner can approve" });
        const tx = await contract.bulkSetApproved(recipients, Boolean(status ?? true));
        const rc = await tx.wait();
        broadcast("tx.status", { hash: tx.hash, status: rc.status });
        res.json({ hash: tx.hash, status: rc.status });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/bulk-eligibility', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const { recipients, status } = req.body || {};
        if (!Array.isArray(recipients) || recipients.length === 0 || recipients.length > 250) return res.status(400).json({ message: "Invalid recipients list" });
        for (const a of recipients) {
            if (!/^0x[a-fA-F0-9]{40}$/.test(String(a))) return res.status(400).json({ message: "Invalid address in list" });
        }
        const owner = await contract.owner();
        const serverAddr = await wallet.getAddress();
        if (owner.toLowerCase() !== serverAddr.toLowerCase()) return res.status(403).json({ message: "Only owner can update eligibility" });
        const tx = await contract.bulkSetEligibility(recipients, Boolean(status ?? true));
        const rc = await tx.wait();
        broadcast("tx.status", { hash: tx.hash, status: rc.status });
        res.json({ hash: tx.hash, status: rc.status });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/bulk-approve-disburse', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const { recipients, amounts, schemeId } = req.body || {};
        if (!Array.isArray(recipients) || !Array.isArray(amounts)) return res.status(400).json({ message: "Invalid payload" });
        if (recipients.length === 0 || recipients.length !== amounts.length || recipients.length > 50) return res.status(400).json({ message: "Array length mismatch or too many recipients" });
        for (const a of recipients) {
            if (!/^0x[a-fA-F0-9]{40}$/.test(String(a))) return res.status(400).json({ message: "Invalid address in list" });
        }
        const parsed = [];
        for (const amt of amounts) {
            const n = Number(String(amt));
            if (!Number.isFinite(n) || n <= 0) return res.status(400).json({ message: "Invalid amount in list" });
            parsed.push(ethers.parseEther(String(amt)));
        }
        const owner = await contract.owner();
        const serverAddr = await wallet.getAddress();
        if (owner.toLowerCase() !== serverAddr.toLowerCase()) return res.status(403).json({ message: "Only owner can disburse" });
        const id = BigInt(Number(schemeId || 0));
        const fn = contract.getFunction("bulkApproveAndDistribute");
        try { await fn.staticCall(id, recipients, parsed); } catch (preErr) {
            const msg = (preErr && preErr.message) || "Bulk preflight failed";
            return res.status(400).json({ message: msg });
        }
        const tx = await contract.bulkApproveAndDistribute(id, recipients, parsed);
        const rc = await tx.wait();
        broadcast("tx.status", { hash: tx.hash, status: rc.status });
        res.json({ hash: tx.hash, status: rc.status });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/token/bulk-distribute', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized || !tokenDistributor) return res.status(503).json({ message: "Token distributor not configured on server" });
        const { tokenAddress, recipients, amounts } = req.body || {};
        if (!/^0x[a-fA-F0-9]{40}$/.test(String(tokenAddress))) return res.status(400).json({ message: "Invalid token address" });
        if (!Array.isArray(recipients) || !Array.isArray(amounts)) return res.status(400).json({ message: "Invalid payload" });
        if (recipients.length === 0 || recipients.length !== amounts.length || recipients.length > 250) return res.status(400).json({ message: "Array length mismatch or too many recipients" });
        for (const a of recipients) { if (!/^0x[a-fA-F0-9]{40}$/.test(String(a))) return res.status(400).json({ message: "Invalid address in list" }); }
        const parsed = [];
        for (const amt of amounts) {
            const n = Number(String(amt));
            if (!Number.isFinite(n) || n <= 0) return res.status(400).json({ message: "Invalid amount in list" });
            parsed.push(ethers.parseUnits(String(amt)));
        }
        const owner = await tokenDistributor.owner();
        const serverAddr = await wallet.getAddress();
        if (owner.toLowerCase() !== serverAddr.toLowerCase()) return res.status(403).json({ message: "Only owner can distribute tokens" });
        const erc20 = new ethers.Contract(tokenAddress, erc20Abi, provider);
        const bal = await erc20.balanceOf(tokenDistributor.target);
        const total = parsed.reduce((acc, v) => acc + v, 0n);
        if (bal < total) return res.status(400).json({ message: "Insufficient token balance in distributor" });
        const tx = await tokenDistributor.bulkDistributeToken(tokenAddress, recipients, parsed);
        const rc = await tx.wait();
        broadcast("tx.status", { hash: tx.hash, status: rc.status });
        try {
            await new DisbursementLog({
                type: 'token_bulk',
                recipients,
                amounts: amounts.map(String),
                txHash: tx.hash,
                status: rc.status === 1 ? 'success' : 'failed'
            }).save();
        } catch {}
        res.json({ hash: tx.hash, status: rc.status });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/token/estimate-bulk', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized || !tokenDistributor) return res.status(503).json({ message: "Token distributor not configured on server" });
        const { tokenAddress, recipients, amounts } = req.body || {};
        if (!/^0x[a-fA-F0-9]{40}$/.test(String(tokenAddress))) return res.status(400).json({ message: "Invalid token address" });
        if (!Array.isArray(recipients) || !Array.isArray(amounts)) return res.status(400).json({ message: "Invalid payload" });
        if (recipients.length === 0 || recipients.length !== amounts.length || recipients.length > 100) return res.status(400).json({ message: "Array length mismatch or too many recipients" });
        const parsed = amounts.map((amt) => ethers.parseUnits(String(amt)));
        const gas = await tokenDistributor.estimateGas.bulkDistributeToken(tokenAddress, recipients, parsed);
        const fee = await estimateCost(gas);
        res.json(fee);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/token/balance', async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const tokenAddress = String(req.query.token || "");
        const addr = String(req.query.address || (tokenDistributor?.target || ""));
        if (!/^0x[a-fA-F0-9]{40}$/.test(String(tokenAddress))) return res.status(400).json({ message: "Invalid token address" });
        if (!/^0x[a-fA-F0-9]{40}$/.test(String(addr))) return res.status(400).json({ message: "Invalid holder address" });
        const erc20 = new ethers.Contract(tokenAddress, erc20Abi, provider);
        const bal = await erc20.balanceOf(addr);
        res.json({ address: addr, balance: bal.toString() });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/token/allowance', async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const tokenAddress = String(req.query.token || "");
        const owner = String(req.query.owner || "");
        const spender = String(req.query.spender || "");
        if (!/^0x[a-fA-F0-9]{40}$/.test(tokenAddress)) return res.status(400).json({ message: "Invalid token address" });
        if (!/^0x[a-fA-F0-9]{40}$/.test(owner)) return res.status(400).json({ message: "Invalid owner address" });
        if (!/^0x[a-fA-F0-9]{40}$/.test(spender)) return res.status(400).json({ message: "Invalid spender address" });
        const erc20 = new ethers.Contract(tokenAddress, ["function allowance(address,address) view returns (uint256)"], provider);
        const amount = await erc20.allowance(owner, spender);
        res.json({ owner, spender, allowance: amount.toString() });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/token/distributions', async (req, res) => {
    try {
        if (!ethersInitialized || !tokenDistributor) return res.json([]);
        const filter = tokenDistributor.filters.TokenDisbursed();
        const events = await tokenDistributor.queryFilter(filter, -1000);
        const blocks = await Promise.all(events.map(e => provider.getBlock(e.blockNumber)));
        const list = events.map((e, idx) => ({
            token: e.args[0],
            beneficiaryAddress: e.args[1],
            amount: e.args[2].toString(),
            timestamp: Number(blocks[idx]?.timestamp || 0),
            hash: e.transactionHash
        }));
        res.json(list);
    } catch (e) { res.json([]); }
});
app.get('/api/tx/:hash', async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const receipt = await provider.getTransactionReceipt(req.params.hash);
        if (!receipt) return res.json({ status: 'pending' });
        const latest = await provider.getBlockNumber();
        const confirmations = Number(latest - receipt.blockNumber);
        res.json({ status: receipt.status === 1 ? 'success' : 'failed', blockNumber: Number(receipt.blockNumber), confirmations });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/admin/disbursement-logs', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const items = await DisbursementLog.find().sort({ createdAt: -1 }).limit(200).lean();
        res.json(items);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/verify/:hash', async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const receipt = await provider.getTransactionReceipt(req.params.hash);
        if (!receipt) return res.json({ verified: false, status: 'pending' });
        const logs = receipt.logs || [];
        let iface;
        try {
            const FundDistributionArtifact = require("./build/contracts/FundDistribution.json");
            iface = new ethers.Interface(FundDistributionArtifact.abi);
        } catch {
            iface = new ethers.Interface(ABI);
        }
        let hasDisbursed = false;
        for (const log of logs) {
            try {
                const parsed = iface.parseLog({ topics: log.topics, data: log.data });
                if (parsed?.name === 'FundsDisbursed' || parsed?.name === 'FundsDistributed') {
                    hasDisbursed = true;
                    break;
                }
            } catch {}
        }
        res.json({ verified: hasDisbursed, status: receipt.status === 1 ? 'success' : 'failed' });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

async function estimateCost(gas) {
    const fee = await provider.getFeeData();
    const g = BigInt(gas);
    let wei;
    if (fee.maxFeePerGas) {
        wei = g * fee.maxFeePerGas;
    } else if (fee.gasPrice) {
        wei = g * fee.gasPrice;
    } else {
        wei = g * ethers.parseUnits("1", "gwei");
    }
    return { gas: g.toString(), costEth: ethers.formatEther(wei), gasPrice: fee.gasPrice?.toString() || null, maxFeePerGas: fee.maxFeePerGas?.toString() || null, maxPriorityFeePerGas: fee.maxPriorityFeePerGas?.toString() || null };
}

app.post('/api/contract/estimate-deposit', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const { amount, schemeId } = req.body || {};
        if (!amount || Number(amount) <= 0) return res.status(400).json({ message: "Invalid amount" });
        let gas;
        if (SIMPLE_MODE) {
            gas = await contract.estimateGas.depositFunds({ value: ethers.parseEther(String(amount)) });
        } else {
            const id = BigInt(Number(schemeId || 1));
            gas = await contract.estimateGas.depositToScheme(id, { value: ethers.parseEther(String(amount)) });
        }
        const fee = await estimateCost(gas);
        res.json(fee);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/estimate-add', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const { address, name, scheme } = req.body || {};
        if (!/^0x[a-fA-F0-9]{40}$/.test(String(address))) return res.status(400).json({ message: "Invalid address" });
        if (!name || !scheme) return res.status(400).json({ message: "Missing data" });
        let gas;
        try {
            gas = await contract.estimateGas.addBeneficiary(address, String(name), String(scheme));
        } catch (e) {
            const msg = (e && e.message) || "Estimate failed";
            return res.status(400).json({ message: msg });
        }
        const fee = await estimateCost(gas);
        res.json(fee);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/estimate-approve', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const { address } = req.body || {};
        if (!/^0x[a-fA-F0-9]{40}$/.test(String(address))) return res.status(400).json({ message: "Invalid address" });
        let gas;
        try {
            gas = await contract.estimateGas.approveBeneficiary(address);
        } catch (e) {
            const msg = (e && e.message) || "Estimate failed";
            return res.status(400).json({ message: msg });
        }
        const fee = await estimateCost(gas);
        res.json(fee);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/estimate-disburse', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const { address, amount } = req.body || {};
        if (!/^0x[a-fA-F0-9]{40}$/.test(String(address))) return res.status(400).json({ message: "Invalid address" });
        if (!amount || Number(amount) <= 0) return res.status(400).json({ message: "Invalid amount" });
        // Pre-check approval and eligibility to avoid opaque revert data
        try {
            const app = await contract.approved(address);
            const el = await contract.eligible(address);
            if (!app) return res.status(400).json({ message: "Beneficiary not approved" });
            if (!el) return res.status(400).json({ message: "Beneficiary not eligible" });
        } catch {}
        let gas;
        try {
            gas = await contract.estimateGas.disburseFunds(address, ethers.parseEther(String(amount)));
        } catch (e) {
            const msg = (e && e.message) || "Estimate failed";
            return res.status(400).json({ message: msg });
        }
        const fee = await estimateCost(gas);
        res.json(fee);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/contract/estimate-bulk', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const { recipients, amounts, schemeId } = req.body || {};
        if (!Array.isArray(recipients) || !Array.isArray(amounts)) return res.status(400).json({ message: "Invalid payload" });
        if (recipients.length === 0 || recipients.length !== amounts.length) return res.status(400).json({ message: "Array length mismatch" });
        if (recipients.length > 250) return res.status(400).json({ message: "Too many beneficiaries (max 250)" });
        for (const a of recipients) {
            if (!/^0x[a-fA-F0-9]{40}$/.test(String(a))) return res.status(400).json({ message: "Invalid address in list" });
        }
        const parsed = amounts.map((amt) => ethers.parseEther(String(amt)));
        const id = BigInt(Number(schemeId || 0));
        let gas;
        try { contract.getFunction("bulkDistribute"); } catch { return res.status(405).json({ message: "Not supported by current contract" }); }
        gas = await contract.estimateGas.bulkDistribute(id, recipients, parsed);
        const fee = await estimateCost(gas);
        res.json(fee);
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/education/scheme', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const { name, description, eligibility, documents, benefit, deadline, chainSchemeId } = req.body || {};
        if (!name) return res.status(400).json({ message: "Name required" });
        const doc = await EducationScheme.create({
            name: String(name),
            description: String(description || ""),
            eligibility: Array.isArray(eligibility) ? eligibility.map(String) : [],
            documents: Array.isArray(documents) ? documents.map(String) : [],
            benefit: String(benefit || ""),
            deadline: deadline ? new Date(deadline) : undefined,
            chainSchemeId: Number.isFinite(Number(chainSchemeId)) ? Number(chainSchemeId) : undefined
        });
        res.json({ id: doc._id });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.put('/api/education/scheme/:id', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body || {};
        const allowed = ['name', 'description', 'eligibility', 'documents', 'benefit', 'deadline', 'chainSchemeId'];
        const set = {};
        for (const k of allowed) {
            if (k in updates) set[k] = updates[k];
        }
        await EducationScheme.findByIdAndUpdate(id, set, { runValidators: true });
        res.json({ ok: true });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/education/scheme/:id', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        await EducationScheme.findByIdAndDelete(id);
        res.json({ ok: true });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/government/scheme', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const { name, description, eligibility, documents, benefit, deadline, chainSchemeId } = req.body || {};
        if (!name) return res.status(400).json({ message: "Name required" });
        const doc = await GovernmentScheme.create({
            name: String(name),
            description: String(description || ""),
            eligibility: Array.isArray(eligibility) ? eligibility.map(String).filter(s => s && s.toLowerCase() !== 'n/a') : [],
            documents: Array.isArray(documents) ? documents.map(String).filter(s => s && s.toLowerCase() !== 'n/a') : [],
            benefit: String(benefit || ""),
            deadline: deadline ? new Date(deadline) : undefined,
            chainSchemeId: Number.isFinite(Number(chainSchemeId)) ? Number(chainSchemeId) : undefined
        });
        res.json({ id: doc._id });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/government/schemes', async (req, res) => {
    try {
        const items = await GovernmentScheme.find().sort({ createdAt: -1 }).lean();
        res.json(items.map(i => ({
            id: String(i._id),
            name: i.name,
            description: i.description,
            eligibility: i.eligibility,
            documents: i.documents,
            benefit: i.benefit,
            deadline: i.deadline ? new Date(i.deadline).toISOString() : null,
            chainSchemeId: i.chainSchemeId ?? null
        })));
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.put('/api/government/scheme/:id', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body || {};
        const allowed = ['name', 'description', 'eligibility', 'documents', 'benefit', 'deadline', 'chainSchemeId'];
        const set = {};
        for (const k of allowed) {
            if (k in updates) set[k] = updates[k];
        }
        if (Array.isArray(set.eligibility)) {
            set.eligibility = set.eligibility.filter(s => String(s).toLowerCase() !== 'n/a');
        }
        if (Array.isArray(set.documents)) {
            set.documents = set.documents.filter(s => String(s).toLowerCase() !== 'n/a');
        }
        await GovernmentScheme.findByIdAndUpdate(id, set, { runValidators: true });
        res.json({ ok: true });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.delete('/api/government/scheme/:id', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        await GovernmentScheme.findByIdAndDelete(id);
        res.json({ ok: true });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/admin/all-schemes', authenticateToken, authorizeAdmin, async (req, res) => {
    try {
        const gov = await GovernmentScheme.find().sort({ createdAt: -1 }).lean();
        const edu = await EducationScheme.find().sort({ createdAt: -1 }).lean();
        res.json({
            government: gov.map(i => ({
                id: String(i._id),
                name: i.name,
                description: i.description,
                eligibility: i.eligibility,
                documents: i.documents,
                benefit: i.benefit,
                deadline: i.deadline ? new Date(i.deadline).toISOString() : null,
                chainSchemeId: i.chainSchemeId ?? null
            })),
            education: edu.map(i => ({
                id: String(i._id),
                name: i.name,
                description: i.description,
                eligibility: i.eligibility,
                documents: i.documents,
                benefit: i.benefit,
                deadline: i.deadline ? new Date(i.deadline).toISOString() : null,
                chainSchemeId: i.chainSchemeId ?? null
            }))
        });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/education/schemes', async (req, res) => {
    try {
        const items = await EducationScheme.find().sort({ createdAt: -1 }).lean();
        res.json(items.map(i => ({
            id: String(i._id),
            name: i.name,
            description: i.description,
            eligibility: i.eligibility,
            documents: i.documents,
            benefit: i.benefit,
            deadline: i.deadline ? new Date(i.deadline).toISOString() : null,
            chainSchemeId: i.chainSchemeId ?? null
        })));
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.post('/api/education/apply', authenticateToken, async (req, res) => {
    try {
        if (!ethersInitialized) return res.status(503).json({ message: "Blockchain not configured on server" });
        const { schemeId, chainSchemeId, ipfsHash } = req.body || {};
        const user = await User.findOne({ token: req.headers.authorization?.replace(/^Bearer\s+/,'') });
        if (!user) return res.status(401).json({ message: "Unauthorized" });
        const doc = await EducationScheme.findById(String(schemeId));
        if (!doc) return res.status(404).json({ message: "Scheme not found" });
        let tx = null;
        const idOnChain = Number.isFinite(Number(chainSchemeId ?? doc.chainSchemeId)) ? Number(chainSchemeId ?? doc.chainSchemeId) : null;
        if (idOnChain) {
            try {
                if (SIMPLE_MODE) {
                    tx = await contract.applyToScheme(idOnChain, String(ipfsHash || "edu"));
                } else {
                    tx = await contract.applyForScheme(idOnChain);
                }
            } catch (onchainErr) {
                return res.status(400).json({ message: (onchainErr && onchainErr.message) || "On-chain apply failed" });
            }
        }
        const appDoc = await EducationApplication.create({
            userId: user._id,
            userEmail: user.email,
            applicantAddress: user.walletAddress,
            educationSchemeId: doc._id,
            status: 'Applied',
            txHash: tx?.hash || null
        });
        if (tx) {
            const rc = await tx.wait();
            broadcast("tx.status", { hash: tx.hash, status: rc.status });
        }
        res.json({ id: appDoc._id, hash: tx?.hash || null });
    } catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/education/my-applications', authenticateToken, async (req, res) => {
    try {
        const user = await User.findOne({ token: req.headers.authorization?.replace(/^Bearer\s+/,'') });
        if (!user) return res.status(401).json({ message: "Unauthorized" });
        const items = await EducationApplication.find({ userId: user._id }).sort({ createdAt: -1 }).lean();
        res.json(items.map(i => ({
            id: String(i._id),
            schemeId: String(i.educationSchemeId),
            status: i.status,
            appliedAt: new Date(i.createdAt).toISOString(),
            txHash: i.txHash || null
        })));
    } catch (e) { res.status(500).json({ message: e.message }); }
});

if (process.env.NODE_ENV !== 'test') {
    const httpServer = app.listen(port, () => console.log(`🚀 Backend on ${port}`));
    try {
        const { Server } = require('ws');
        wss = new Server({ server: httpServer, path: "/api/ws" });
        wss.on('connection', (ws) => {
            wsClients.add(ws);
            ws.on('close', () => wsClients.delete(ws));
        });
        if (ethersInitialized) {
            provider.on('block', (bn) => broadcast("block", { number: Number(bn) }));
            const safeOn = (eventName, handler) => {
                try {
                    const makeFilter = contract.filters?.[eventName];
                    if (typeof makeFilter === "function") {
                        const filter = makeFilter();
                        contract.on(filter, handler);
                    }
                } catch {}
            };
            safeOn('FundsDisbursed', (beneficiary, amount, scheme) => {
                broadcast("funds.disbursed", { beneficiary, amount: ethers.formatEther(amount), scheme });
            });
            safeOn('FundsDistributed', (schemeId, beneficiary, amount) => {
                broadcast("funds.disbursed", { beneficiary, amount: ethers.formatEther(amount), schemeId: Number(schemeId) });
            });
            safeOn('TransferFailed', (beneficiary, amount, schemeId, data) => {
                broadcast("funds.failed", { beneficiary, amount: ethers.formatEther(amount), schemeId: Number(schemeId) });
            });
            safeOn('ApplicationStatusUpdated', (schemeId, applicant, status) => {
                broadcast("application.status", { schemeId: Number(schemeId), applicant, status: Number(status) });
            });
            safeOn('EligibilityUpdated', (beneficiary, ok) => {
                broadcast("eligibility.updated", { beneficiary, eligible: !!ok });
            });
            try {
                if (tokenDistributor) {
                    tokenDistributor.on("TokenDisbursed", (token, beneficiary, amount) => {
                        broadcast("token.disbursed", { token, beneficiary, amount: amount.toString() });
                    });
                    tokenDistributor.on("TokenTransferFailed", (token, beneficiary, amount) => {
                        broadcast("token.failed", { token, beneficiary, amount: amount.toString() });
                    });
                }
            } catch {}
        }
    } catch {}
}

module.exports = { app, computeRoleForUser, User, __attachContractForTest: (p, w, c) => { provider = p; wallet = w; contract = c; ethersInitialized = true; } };
