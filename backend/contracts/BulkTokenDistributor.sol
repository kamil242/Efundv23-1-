// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract BulkTokenDistributor is Ownable {
    event TokenDisbursed(address indexed token, address indexed beneficiary, uint256 amount);
    event TokenTransferFailed(address indexed token, address indexed beneficiary, uint256 amount, bytes data);

    constructor() Ownable(msg.sender) {}

    function tokenBalance(address token) external view returns (uint256) {
        return IERC20(token).balanceOf(address(this));
    }

    function bulkDistributeToken(address token, address[] calldata recipients, uint256[] calldata amounts)
        external
        onlyOwner
        returns (uint256 successCount, uint256 failCount)
    {
        uint256 len = recipients.length;
        if (len == 0 || len != amounts.length) revert();
        if (len > 250) revert();
        uint256 total = 0;
        for (uint256 i = 0; i < len; i++) {
            total += amounts[i];
        }
        uint256 bal = IERC20(token).balanceOf(address(this));
        require(bal >= total, "Insufficient token balance");
        for (uint256 i = 0; i < len; i++) {
            address to = recipients[i];
            uint256 amount = amounts[i];
            if (to == address(0) || amount == 0) { emit TokenTransferFailed(token, to, amount, ""); failCount++; continue; }
            (bool ok, bytes memory data) = token.call(abi.encodeWithSelector(IERC20.transfer.selector, to, amount));
            bool transferred = ok && (data.length == 0 || (data.length == 32 && abi.decode(data, (bool))));
            if (!transferred) { emit TokenTransferFailed(token, to, amount, data); failCount++; continue; }
            emit TokenDisbursed(token, to, amount);
            successCount++;
        }
    }
}
