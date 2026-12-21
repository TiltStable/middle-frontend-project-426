.PHONY: install setup build start lint typecheck test test:e2e contract

install:
	npm ci

setup: install

build:
	npm run build

start:
	npm start

lint:
	npm run lint

typecheck:
	npm run typecheck

test:
	npm test -s

test:e2e:
	npm run test:e2e

contract:
	npm run contract
