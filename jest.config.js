module.exports = {
    testEnvironment: 'node',
    testMatch: ['<rootDir>/tests/**/*.test.js'],
    collectCoverageFrom: ['src/**/*.js', '!src/server.js'],
    verbose: true
};
