.PHONY: install setup build start lint typecheck test contract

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

contract:
	npm run contract
