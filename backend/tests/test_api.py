def _auth_headers(client):
    res = client.post("/api/v1/auth/login", json={"username": "admin", "password": "admin123"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_auth_login_and_me(client):
    bad = client.post("/api/v1/auth/login", json={"username": "admin", "password": "wrong"})
    assert bad.status_code == 401

    headers = _auth_headers(client)
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["username"] == "admin"

    unauth = client.get("/api/v1/emails")
    assert unauth.status_code == 401


def test_email_crud_and_generate(client):
    headers = _auth_headers(client)

    gen = client.post("/api/v1/emails/generate", json={"prefix": "demo", "provider": "custom"}, headers=headers)
    assert gen.status_code == 201
    email_id = gen.json()["id"]
    assert gen.json()["email_address"].startswith("demo.")

    listed = client.get("/api/v1/emails?search=demo", headers=headers)
    assert listed.status_code == 200
    assert listed.json()["total"] == 1

    updated = client.put(
        f"/api/v1/emails/{email_id}",
        json={"status": "disabled", "notes": "Updated note"},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "disabled"

    deleted = client.delete(f"/api/v1/emails/{email_id}", headers=headers)
    assert deleted.status_code == 200


def test_picsart_register_sync_and_customer_credit_flow(client):
    headers = _auth_headers(client)

    email = client.post("/api/v1/emails/generate", json={"prefix": "flow", "provider": "custom"}, headers=headers).json()

    reg = client.post(f"/api/v1/picsart-accounts/register-from-email/{email['id']}", headers=headers)
    assert reg.status_code == 201
    pa = reg.json()
    assert pa["current_credits"] == 100

    synced = client.post(f"/api/v1/picsart-accounts/{pa['id']}/sync-credits", headers=headers)
    assert synced.status_code == 200
    assert synced.json()["current_credits"] == 100

    grant = client.post(
        "/api/v1/customer-credits",
        json={
            "customer_name": "Nguyen Van A",
            "customer_contact": "0909123456",
            "package_name": "Pro 40",
            "picsart_account_id": pa["id"],
            "credits_granted": 40,
            "amount_paid": 250000,
        },
        headers=headers,
    )
    assert grant.status_code == 201
    assert grant.json()["picsart_username"] == pa["picsart_username"]

    pa_after = client.get(f"/api/v1/picsart-accounts/{pa['id']}", headers=headers).json()
    assert pa_after["status"] == "assigned"
    assert pa_after["current_credits"] == 60
    assert pa_after["total_credits_used"] == 40


def test_full_pipeline_and_job_logs_crud(client):
    headers = _auth_headers(client)

    pipe = client.post(
        "/api/v1/job-logs/run-pipeline",
        json={
            "email_prefix": "auto",
            "email_provider": "custom",
            "customer_name": "Tran Thi B",
            "customer_contact": "tranb@example.com",
            "package_name": "Starter 100",
            "credits_to_grant": 100,
            "amount_paid": 199000,
        },
        headers=headers,
    )
    assert pipe.status_code == 201
    body = pipe.json()
    assert body["status"] == "success"
    assert body["email_account_id"] is not None
    assert body["picsart_account_id"] is not None
    assert body["customer_credit_id"] is not None

    logs = client.get("/api/v1/job-logs?job_type=full_pipeline", headers=headers)
    assert logs.status_code == 200
    assert logs.json()["total"] == 1

    summary = client.get("/api/v1/dashboard/summary", headers=headers)
    assert summary.status_code == 200
    assert summary.json()["metrics"]["total_picsart_accounts"] == 1
    assert summary.json()["cli_status"]["mode"] == "mock"


def test_real_html_email_sanitize_and_otp_extraction():
    from app.services.email_providers import sanitize_and_parse_email_html

    raw_html = (
        '<html><body><script>alert("xss")</script>'
        '<p>Mã xác thực Picsart của bạn là <strong>482910</strong>.</p>'
        '<a href="https://picsart.com/verify?token=abc123">Xác thực ngay</a></body></html>'
    )
    parsed = sanitize_and_parse_email_html(raw_html=raw_html)
    assert "<script>" not in parsed["html"]
    assert "482910" in parsed["otp_codes"]
    assert "https://picsart.com/verify?token=abc123" in parsed["verification_links"]


def test_settings_get_update_and_cli_test(client):
    headers = _auth_headers(client)

    res = client.get("/api/v1/settings", headers=headers)
    assert res.status_code == 200
    assert res.json()["picsart_cli_mode"] == "mock"

    upd = client.put(
        "/api/v1/settings",
        json={"picsart_default_email_domain": "nexoratech.com.vn", "imap_port": 993},
        headers=headers,
    )
    assert upd.status_code == 200
    assert upd.json()["picsart_default_email_domain"] == "nexoratech.com.vn"

    cli = client.post("/api/v1/settings/test-cli", headers=headers)
    assert cli.status_code == 200
    assert cli.json()["success"] is True


def test_complete_onboarding_wizard_endpoint(client):
    headers = _auth_headers(client)
    email = client.post(
        "/api/v1/emails/generate",
        json={"prefix": "wiz", "provider": "custom"},
        headers=headers,
    ).json()

    res = client.post(
        f"/api/v1/picsart-accounts/complete-onboarding/{email['id']}",
        json={"picsart_username": "wiz_picsart_user", "current_credits": 150, "sync_from_cli": False},
        headers=headers,
    )
    assert res.status_code == 201
    assert res.json()["picsart_username"] == "wiz_picsart_user"
    assert res.json()["current_credits"] == 150

    email_after = client.get(f"/api/v1/emails/{email['id']}", headers=headers).json()
    assert email_after["status"] == "registered"


def test_gmail_dot_trick_preserves_cloud_suffix(client):
    headers = _auth_headers(client)
    generated = set()
    for _ in range(5):
        res = client.post(
            "/api/v1/emails/generate",
            json={
                "prefix": "picsart",
                "provider": "gmail_dot",
                "domain": "nguyenlehai.cloud@gmail.com",
            },
            headers=headers,
        )
        assert res.status_code == 201
        addr = res.json()["email_address"]
        assert addr.endswith(".cloud@gmail.com")
        local_before_cloud = addr.removesuffix(".cloud@gmail.com")
        assert local_before_cloud.count(".") == 1
        assert local_before_cloud.replace(".", "") == "nguyenlehai"
        assert ".." not in addr
        assert not addr.startswith(".")
        generated.add(addr)

    assert len(generated) == 5


def test_bulk_generate_emails_random_and_gmail_dot(client):
    headers = _auth_headers(client)

    res_custom = client.post(
        "/api/v1/emails/generate-bulk",
        json={"count": 6, "provider": "cloudflare_imap", "prefix": None, "domain": "nexoratech.com.vn"},
        headers=headers,
    )
    assert res_custom.status_code == 201
    body = res_custom.json()
    assert body["created_count"] == 6
    assert body["requested_count"] == 6
    addrs = [item["email_address"] for item in body["created"]]
    assert len(set(addrs)) == 6
    assert all(a.endswith("@nexoratech.com.vn") for a in addrs)

    res_gmail = client.post(
        "/api/v1/emails/generate-bulk",
        json={"count": 5, "provider": "gmail_dot", "domain": "myuser.cloud@gmail.com"},
        headers=headers,
    )
    assert res_gmail.status_code == 201
    g_body = res_gmail.json()
    assert g_body["created_count"] == 5
    g_addrs = [item["email_address"] for item in g_body["created"]]
    assert len(set(g_addrs)) == 5
    assert all(a.endswith(".cloud@gmail.com") for a in g_addrs)


def test_picsart_python_clients_and_endpoints(client, monkeypatch):
    from app.services.picsart_python_client import CLICommandResult, PicsartCLIClient, PicsartRestClient, RestAPIResult

    headers = _auth_headers(client)

    # 1. Mock REST API balance check + sync into a PicsartAccount
    email = client.post("/api/v1/emails/generate", json={"prefix": "pycredit", "provider": "custom"}, headers=headers).json()
    pa = client.post(f"/api/v1/picsart-accounts/register-from-email/{email['id']}", headers=headers).json()

    def _fake_balance(self):
        return RestAPIResult(success=True, status_code=200, data={"credits": 250}, credits_remaining=250)

    monkeypatch.setattr(PicsartRestClient, "get_balance", _fake_balance)
    bal_res = client.post(
        "/api/v1/picsart-accounts/api-key/balance",
        json={"api_key": "test-picsart-api-key-1234", "account_id": pa["id"]},
        headers=headers,
    )
    assert bal_res.status_code == 200
    assert bal_res.json()["credits"] == 250
    assert bal_res.json()["synced_account"]["current_credits"] == 250

    # 2. Mock CLI image generation action via account's cli_profile
    def _fake_gen_image(self, prompt, model=None, download_dir=None, max_cost=None):
        return CLICommandResult(
            success=True,
            command=["gen-ai", "image", "-p", prompt],
            cli_profile=self.cli_profile,
            returncode=0,
            data={"url": "https://cdn.picsart.io/demo.png", "prompt": prompt},
        )

    monkeypatch.setattr(PicsartCLIClient, "generate_image", _fake_gen_image)
    cli_res = client.post(
        f"/api/v1/picsart-accounts/{pa['id']}/cli-run",
        json={"action": "image", "prompt": "minimal cloud icon"},
        headers=headers,
    )
    assert cli_res.status_code == 200
    assert cli_res.json()["success"] is True
    assert cli_res.json()["result"]["url"] == "https://cdn.picsart.io/demo.png"


def test_metadata_endpoint_returns_live_options(client):
    headers = _auth_headers(client)
    res = client.get("/api/v1/metadata", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert body["default_email_domain"]
    assert len(body["emails"]["statuses"]) >= 4
    assert any(p["value"] == "gmail_dot" for p in body["emails"]["providers"])
    assert len(body["picsart"]["statuses"]) >= 4
    assert any(a["value"] == "image" for a in body["picsart"]["cli_actions"])
    assert len(body["customer_credits"]["statuses"]) >= 3
    assert len(body["job_logs"]["job_types"]) >= 5





