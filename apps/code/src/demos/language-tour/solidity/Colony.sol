// SPDX-License-Identifier: UNLICENSED
// Penguin colony census: total, largest colony, and a status label per colony.
pragma solidity ^0.8.20;

contract Colony {
    enum Status { Thriving, Stable, Fragile }

    struct Entry {
        string name;
        uint256 birds;
    }

    Entry[] public colonies;

    event Counted(string name, uint256 birds, Status status);

    constructor() {
        colonies.push(Entry("Ross Point", 1240));
        colonies.push(Entry("Cape Ardent", 860));
        colonies.push(Entry("Shelf Rock", 2310));
        colonies.push(Entry("Little Floe", 95));
    }

    function statusOf(uint256 birds) public pure returns (Status) {
        if (birds >= 1000) return Status.Thriving;
        if (birds >= 200) return Status.Stable;
        return Status.Fragile;
    }

    function census() external returns (uint256 total, string memory largestName) {
        uint256 largest;
        for (uint256 i = 0; i < colonies.length; i++) {
            Entry storage c = colonies[i];
            total += c.birds;
            if (c.birds > largest) {
                largest = c.birds;
                largestName = c.name;
            }
            emit Counted(c.name, c.birds, statusOf(c.birds));
        }
    }
}
