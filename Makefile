.PHONY: init up down logs test package

init:
	@if [ ! -f .env ]; then cp .env.example .env; echo "Created .env; edit it and replace example secrets before running make up."; else echo ".env already exists."; fi

up:
	@python3 scripts/check_env.py
	docker compose up --build

down:
	docker compose down

logs:
	docker compose logs -f api web

test:
	cd backend && ./mvnw test
	cd frontend && npm test -- --run

package:
	python3 scripts/package_project.py
