-- =============================================================================
-- Create tables present in atlas_apac but missing from atlas_emea
-- Generated from local atlas_apac PostgreSQL 16 on 2026-11-22
-- Tables: 33 (public schema)
-- Scope: schema-only; no table data, ownership, or privileges copied
-- Run in DBeaver or another PostgreSQL SQL client connected to atlas_emea.
-- The script is transactional and stops on the first SQL error.
-- =============================================================================

BEGIN;
--
-- PostgreSQL database dump
--

-- Dumped from database version 16.11
-- Dumped by pg_dump version 16.11

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: ack_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ack_queue (
    ack_queue_id integer NOT NULL,
    message_id public.citext DEFAULT ''::public.citext NOT NULL,
    error_code integer DEFAULT 0 NOT NULL,
    error_message public.citext DEFAULT ''::public.citext NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: ack_queue_ack_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.ack_queue_ack_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ack_queue_ack_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.ack_queue_ack_queue_id_seq1 OWNED BY public.ack_queue.ack_queue_id;


--
-- Name: amp_work_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.amp_work_queue (
    amp_work_queue_id integer NOT NULL,
    version public.citext DEFAULT ''::public.citext NOT NULL,
    remove boolean,
    version_to_remove public.citext,
    wipe boolean,
    load boolean,
    effective_date timestamp without time zone,
    message public.citext,
    moby_group_name public.citext DEFAULT ''::public.citext NOT NULL,
    selected_entity public.citext,
    selected_legacy_instances public.citext,
    status smallint DEFAULT 0 NOT NULL,
    batch_load_from_date timestamp without time zone,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: amp_work_queue_amp_work_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.amp_work_queue_amp_work_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: amp_work_queue_amp_work_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.amp_work_queue_amp_work_queue_id_seq1 OWNED BY public.amp_work_queue.amp_work_queue_id;


--
-- Name: api_user; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.api_user (
    api_user_id bigint NOT NULL,
    api_key_hash public.citext DEFAULT ''::public.citext NOT NULL,
    app_name public.citext DEFAULT ''::public.citext NOT NULL,
    user_name public.citext DEFAULT ''::public.citext NOT NULL,
    authorized_apis json DEFAULT '0'::json NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: api_user_api_user_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.api_user_api_user_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: api_user_api_user_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.api_user_api_user_id_seq1 OWNED BY public.api_user.api_user_id;


--
-- Name: application_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.application_log (
    application_log_id bigint NOT NULL,
    application_name public.citext DEFAULT ''::public.citext NOT NULL,
    user_name public.citext DEFAULT ''::public.citext NOT NULL,
    log_time timestamp without time zone,
    log_level public.citext DEFAULT ''::public.citext NOT NULL,
    correlation_id public.citext DEFAULT NULLIF(current_setting('correlation.id'::text, true), ''::text),
    instance_id public.citext,
    working_set_bytes bigint,
    peak_working_set_bytes bigint,
    message public.citext,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: application_log_application_log_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.application_log_application_log_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: application_log_application_log_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.application_log_application_log_id_seq1 OWNED BY public.application_log.application_log_id;


--
-- Name: application_setting; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.application_setting (
    application_setting_id bigint NOT NULL,
    application_name public.citext DEFAULT ''::public.citext NOT NULL,
    group_id public.citext DEFAULT ''::public.citext NOT NULL,
    unit_id public.citext DEFAULT ''::public.citext NOT NULL,
    description public.citext DEFAULT ''::public.citext NOT NULL,
    country_code json DEFAULT '0'::json NOT NULL,
    terminal_region json DEFAULT '0'::json NOT NULL,
    terminal_subregion json DEFAULT '0'::json NOT NULL,
    terminal_type json DEFAULT '0'::json NOT NULL,
    customer_type json DEFAULT '0'::json NOT NULL,
    product_class json DEFAULT '0'::json NOT NULL,
    terminal_id json DEFAULT '0'::json NOT NULL,
    setting json DEFAULT '0'::json NOT NULL,
    sequence integer DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: application_setting_application_setting_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.application_setting_application_setting_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: application_setting_application_setting_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.application_setting_application_setting_id_seq1 OWNED BY public.application_setting.application_setting_id;


--
-- Name: application_status_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.application_status_log (
    application_status_log_id bigint NOT NULL,
    application_name public.citext DEFAULT ''::public.citext NOT NULL,
    type public.citext DEFAULT ''::public.citext NOT NULL,
    hosted boolean GENERATED ALWAYS AS (
CASE
    WHEN ((svc_version OPERATOR(public.<>) ''::public.citext) AND (user_name OPERATOR(public.=) 'lb_services'::public.citext)) THEN true
    ELSE false
END) STORED,
    start_time timestamp without time zone,
    heartbeat_time timestamp without time zone,
    end_time timestamp without time zone,
    checkpoint_time timestamp without time zone,
    user_name public.citext DEFAULT ''::public.citext NOT NULL,
    machine_name public.citext DEFAULT ''::public.citext NOT NULL,
    svc_version public.citext,
    instance_id public.citext,
    working_set_bytes bigint,
    peak_working_set_bytes bigint,
    gc_heap_bytes bigint,
    gc_index bigint,
    shutdown boolean DEFAULT false NOT NULL,
    deleted boolean DEFAULT false,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: application_status_log_application_status_log_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.application_status_log_application_status_log_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: application_status_log_application_status_log_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.application_status_log_application_status_log_id_seq1 OWNED BY public.application_status_log.application_status_log_id;


--
-- Name: async_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.async_queue (
    async_queue_id integer NOT NULL,
    type public.citext DEFAULT ''::public.citext NOT NULL,
    key bigint DEFAULT 0 NOT NULL,
    key_table_name public.citext,
    status smallint DEFAULT 0 NOT NULL,
    attempts integer,
    duplicate_data_key json DEFAULT '0'::json NOT NULL,
    last_attempt_date timestamp without time zone,
    request_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: async_queue_async_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.async_queue_async_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: async_queue_async_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.async_queue_async_queue_id_seq1 OWNED BY public.async_queue.async_queue_id;


--
-- Name: audit_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_log (
    audit_log_id bigint NOT NULL,
    change_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    type public.citext DEFAULT ''::public.citext NOT NULL,
    table_name public.citext DEFAULT ''::public.citext NOT NULL,
    row_key public.citext DEFAULT ''::public.citext NOT NULL,
    operation public.citext DEFAULT ''::public.citext NOT NULL,
    database_user public.citext DEFAULT SESSION_USER,
    application_user public.citext DEFAULT NULLIF(current_setting('application.user'::text, true), ''::text),
    application_name public.citext DEFAULT NULLIF(current_setting('application_name'::text, true), ''::text),
    source_system public.citext DEFAULT NULLIF(current_setting('source.system'::text, true), ''::text),
    correlation_id public.citext DEFAULT NULLIF(current_setting('correlation.id'::text, true), ''::text),
    pid bigint DEFAULT pg_backend_pid(),
    new_data json,
    prior_data json
);


--
-- Name: audit_log_audit_log_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.audit_log_audit_log_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: audit_log_audit_log_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.audit_log_audit_log_id_seq1 OWNED BY public.audit_log.audit_log_id;


--
-- Name: auto_mailer_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auto_mailer_queue (
    auto_mailer_queue_id integer NOT NULL,
    transaction public.citext DEFAULT ''::public.citext NOT NULL,
    base_table public.citext DEFAULT ''::public.citext NOT NULL,
    base_table_pk public.citext DEFAULT ''::public.citext NOT NULL,
    base_table_sk jsonb,
    action public.citext DEFAULT ''::public.citext NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: auto_mailer_queue_auto_mailer_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.auto_mailer_queue_auto_mailer_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: auto_mailer_queue_auto_mailer_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.auto_mailer_queue_auto_mailer_queue_id_seq1 OWNED BY public.auto_mailer_queue.auto_mailer_queue_id;


--
-- Name: balance_horizon_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.balance_horizon_queue (
    balance_horizon_queue_id integer NOT NULL,
    balance_horizon_session_id bigint DEFAULT 0 NOT NULL,
    balance_horizon_session_client_id public.citext DEFAULT 0 NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    instance_id public.citext DEFAULT ''::public.citext NOT NULL,
    processing_started_at timestamp without time zone,
    attempts smallint DEFAULT 0 NOT NULL,
    last_attempt_date timestamp without time zone,
    horizon boolean,
    driver_day_id bigint DEFAULT 0 NOT NULL,
    driver_day_stop_id bigint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: balance_horizon_queue_balance_horizon_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.balance_horizon_queue_balance_horizon_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: balance_horizon_queue_balance_horizon_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.balance_horizon_queue_balance_horizon_queue_id_seq1 OWNED BY public.balance_horizon_queue.balance_horizon_queue_id;


--
-- Name: client_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.client_queue (
    client_queue_id integer NOT NULL,
    client_request_id bigint DEFAULT 0 NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: client_queue_client_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.client_queue_client_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: client_queue_client_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.client_queue_client_queue_id_seq1 OWNED BY public.client_queue.client_queue_id;


--
-- Name: demand_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.demand_queue (
    demand_queue_id integer NOT NULL,
    customer_id bigint DEFAULT 0 NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: demand_queue_demand_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.demand_queue_demand_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: demand_queue_demand_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.demand_queue_demand_queue_id_seq1 OWNED BY public.demand_queue.demand_queue_id;


--
-- Name: driver_day_snapshot; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.driver_day_snapshot (
    driver_day_snapshot_id bigint NOT NULL,
    snapshot_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    driver_day_id bigint DEFAULT 0 NOT NULL,
    snapshot json,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: driver_day_snapshot_driver_day_snapshot_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.driver_day_snapshot_driver_day_snapshot_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: driver_day_snapshot_driver_day_snapshot_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.driver_day_snapshot_driver_day_snapshot_id_seq1 OWNED BY public.driver_day_snapshot.driver_day_snapshot_id;


--
-- Name: email_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.email_queue (
    email_queue_id integer NOT NULL,
    from_address public.citext DEFAULT ''::public.citext NOT NULL,
    to_address public.citext DEFAULT ''::public.citext NOT NULL,
    subject public.citext DEFAULT ''::public.citext NOT NULL,
    body public.citext DEFAULT ''::public.citext NOT NULL,
    body_type public.citext DEFAULT ''::public.citext NOT NULL,
    attachment public.citext DEFAULT ''::public.citext NOT NULL,
    attachment_type public.citext DEFAULT ''::public.citext NOT NULL,
    attachment_file_name public.citext DEFAULT ''::public.citext NOT NULL,
    type public.citext DEFAULT ''::public.citext NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: email_queue_email_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.email_queue_email_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: email_queue_email_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.email_queue_email_queue_id_seq1 OWNED BY public.email_queue.email_queue_id;


--
-- Name: forecast_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.forecast_queue (
    forecast_queue_id integer NOT NULL,
    customer_id bigint DEFAULT 0 NOT NULL,
    transaction public.citext DEFAULT ''::public.citext NOT NULL,
    base_table_sk public.citext DEFAULT ''::public.citext NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: forecast_queue_forecast_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.forecast_queue_forecast_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: forecast_queue_forecast_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.forecast_queue_forecast_queue_id_seq1 OWNED BY public.forecast_queue.forecast_queue_id;


--
-- Name: interface_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.interface_log (
    interface_log_id integer NOT NULL,
    direction public.citext DEFAULT ''::public.citext NOT NULL,
    key_id bigint DEFAULT 0 NOT NULL,
    type public.citext DEFAULT ''::public.citext NOT NULL,
    start_time timestamp without time zone,
    end_time timestamp without time zone,
    message_id public.citext DEFAULT ''::public.citext NOT NULL,
    message_path public.citext DEFAULT ''::public.citext NOT NULL,
    status public.citext DEFAULT ''::public.citext NOT NULL,
    attempt integer DEFAULT 0 NOT NULL,
    payload public.citext DEFAULT ''::public.citext NOT NULL,
    sqs_message public.citext DEFAULT ''::public.citext NOT NULL,
    error public.citext DEFAULT ''::public.citext NOT NULL,
    correlation_id public.citext DEFAULT NULLIF(current_setting('correlation.id'::text, true), ''::text),
    instance_id public.citext,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: interface_log_interface_log_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.interface_log_interface_log_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: interface_log_interface_log_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.interface_log_interface_log_id_seq1 OWNED BY public.interface_log.interface_log_id;


--
-- Name: merge_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.merge_queue (
    merge_queue_id integer NOT NULL,
    driver_day_id bigint DEFAULT 0 NOT NULL,
    transaction public.citext DEFAULT ''::public.citext NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: merge_queue_merge_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.merge_queue_merge_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: merge_queue_merge_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.merge_queue_merge_queue_id_seq1 OWNED BY public.merge_queue.merge_queue_id;


--
-- Name: moby_application_setting; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.moby_application_setting (
    moby_application_setting_id bigint DEFAULT public.get_next_sequence_value('moby_application_setting_moby_application_setting_id_seq'::text) NOT NULL,
    legacy_instance public.citext DEFAULT ''::public.citext NOT NULL,
    app_name public.citext DEFAULT ''::public.citext NOT NULL,
    app_setting_name public.citext DEFAULT ''::public.citext NOT NULL,
    app_setting_value public.citext,
    app_setting_id bigint DEFAULT 0 NOT NULL,
    parent_app_setting_id bigint,
    deleted boolean DEFAULT false,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: moby_delivery_ticket; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.moby_delivery_ticket (
    moby_delivery_ticket_id bigint NOT NULL,
    trip_key public.citext DEFAULT ''::public.citext NOT NULL,
    segment_idn integer DEFAULT 0 NOT NULL,
    ticket_image public.citext DEFAULT ''::public.citext NOT NULL,
    email_sent boolean DEFAULT false NOT NULL,
    sent_to_sap boolean DEFAULT false NOT NULL,
    deleted boolean DEFAULT false,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: moby_delivery_ticket_moby_delivery_ticket_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.moby_delivery_ticket_moby_delivery_ticket_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: moby_delivery_ticket_moby_delivery_ticket_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.moby_delivery_ticket_moby_delivery_ticket_id_seq1 OWNED BY public.moby_delivery_ticket.moby_delivery_ticket_id;


--
-- Name: moby_field_printers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.moby_field_printers (
    moby_field_printers_id bigint DEFAULT public.get_next_sequence_value('moby_field_printers_moby_field_printers_id_seq'::text) NOT NULL,
    plant_id public.citext DEFAULT ''::public.citext NOT NULL,
    printer_address public.citext DEFAULT ''::public.citext NOT NULL,
    description public.citext DEFAULT ''::public.citext NOT NULL,
    default_printer boolean DEFAULT false NOT NULL,
    deleted boolean DEFAULT false,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    duplex_printing boolean DEFAULT false NOT NULL
);


--
-- Name: moby_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.moby_log (
    moby_log_id bigint DEFAULT public.get_next_sequence_value('moby_log_moby_log_id_seq'::text) NOT NULL,
    device_id public.citext DEFAULT ''::public.citext NOT NULL,
    log_entry_time timestamp without time zone,
    sequence_num integer DEFAULT 0 NOT NULL,
    active_user public.citext DEFAULT ''::public.citext NOT NULL,
    log_text public.citext DEFAULT ''::public.citext NOT NULL,
    deleted boolean DEFAULT false,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: moby_print_response; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.moby_print_response (
    moby_print_response_id bigint NOT NULL,
    moby_print_request_id bigint DEFAULT 0 NOT NULL,
    segment_idn integer DEFAULT 0 NOT NULL,
    to_account_num public.citext DEFAULT ''::public.citext NOT NULL,
    to_loc_num bigint DEFAULT 0 NOT NULL,
    doc_type integer DEFAULT 0 NOT NULL,
    doc_image public.citext DEFAULT ''::public.citext NOT NULL,
    deleted boolean DEFAULT false,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: moby_print_response_moby_print_response_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.moby_print_response_moby_print_response_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: moby_print_response_moby_print_response_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.moby_print_response_moby_print_response_id_seq1 OWNED BY public.moby_print_response.moby_print_response_id;


--
-- Name: moby_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.moby_queue (
    moby_queue_id integer NOT NULL,
    trip_key public.citext DEFAULT ''::public.citext NOT NULL,
    transaction public.citext DEFAULT ''::public.citext NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: moby_queue_moby_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.moby_queue_moby_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: moby_queue_moby_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.moby_queue_moby_queue_id_seq1 OWNED BY public.moby_queue.moby_queue_id;


--
-- Name: monitor_status_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.monitor_status_log (
    monitor_status_log_id bigint DEFAULT public.get_next_sequence_value('monitor_status_log_monitor_status_log_id_seq'::text) NOT NULL,
    monitor_status_id bigint DEFAULT 0 NOT NULL,
    type public.citext DEFAULT ''::public.citext NOT NULL,
    last_sent timestamp without time zone,
    status public.citext DEFAULT ''::public.citext NOT NULL,
    incident_number public.citext DEFAULT ''::public.citext NOT NULL,
    sys_id public.citext DEFAULT ''::public.citext NOT NULL,
    message public.citext DEFAULT ''::public.citext NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: paperwork_request_document; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.paperwork_request_document (
    paperwork_request_document_id bigint NOT NULL,
    paperwork_request_id bigint DEFAULT 0 NOT NULL,
    base64_pdf public.citext DEFAULT ''::public.citext NOT NULL,
    deleted boolean DEFAULT false,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: paperwork_request_document_paperwork_request_document_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.paperwork_request_document_paperwork_request_document_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: paperwork_request_document_paperwork_request_document_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.paperwork_request_document_paperwork_request_document_id_seq1 OWNED BY public.paperwork_request_document.paperwork_request_document_id;


--
-- Name: paperwork_request_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.paperwork_request_queue (
    paperwork_request_queue_id integer NOT NULL,
    paperwork_request_id bigint DEFAULT 0 NOT NULL,
    secondary_key public.citext,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: paperwork_request_queue_paperwork_request_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.paperwork_request_queue_paperwork_request_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: paperwork_request_queue_paperwork_request_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.paperwork_request_queue_paperwork_request_queue_id_seq1 OWNED BY public.paperwork_request_queue.paperwork_request_queue_id;


--
-- Name: planned_trip_snapshot; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.planned_trip_snapshot (
    planned_trip_snapshot_id bigint NOT NULL,
    snapshot_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    planned_trip_id bigint DEFAULT 0 NOT NULL,
    user_id bigint DEFAULT 0 NOT NULL,
    action_id bigint DEFAULT 0 NOT NULL,
    action public.citext DEFAULT ''::public.citext NOT NULL,
    driver_day_id bigint DEFAULT 0 NOT NULL,
    snapshot json,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: planned_trip_snapshot_planned_trip_snapshot_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.planned_trip_snapshot_planned_trip_snapshot_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: planned_trip_snapshot_planned_trip_snapshot_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.planned_trip_snapshot_planned_trip_snapshot_id_seq1 OWNED BY public.planned_trip_snapshot.planned_trip_snapshot_id;


--
-- Name: print_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.print_queue (
    print_queue_id integer NOT NULL,
    document public.citext DEFAULT ''::public.citext NOT NULL,
    document_type public.citext DEFAULT ''::public.citext NOT NULL,
    document_file_name public.citext DEFAULT ''::public.citext NOT NULL,
    destination_queue public.citext DEFAULT ''::public.citext NOT NULL,
    type public.citext DEFAULT ''::public.citext NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    print_attributes jsonb DEFAULT '{}'::jsonb NOT NULL
);


--
-- Name: print_queue_print_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.print_queue_print_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: print_queue_print_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.print_queue_print_queue_id_seq1 OWNED BY public.print_queue.print_queue_id;


--
-- Name: saf; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.saf (
    saf_id integer NOT NULL,
    transaction public.citext DEFAULT ''::public.citext NOT NULL,
    action public.citext DEFAULT ''::public.citext NOT NULL,
    base_table public.citext DEFAULT ''::public.citext NOT NULL,
    base_table_pk public.citext DEFAULT ''::public.citext NOT NULL,
    base_table_sk jsonb,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: saf_saf_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.saf_saf_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: saf_saf_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.saf_saf_id_seq1 OWNED BY public.saf.saf_id;


--
-- Name: service_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.service_log (
    service_log_id bigint NOT NULL,
    start_time timestamp without time zone,
    end_time timestamp without time zone,
    user_name public.citext DEFAULT ''::public.citext NOT NULL,
    user_impersonation public.citext,
    user_agent public.citext,
    request_scheme public.citext,
    request_host public.citext,
    request_path public.citext,
    request_query public.citext,
    request_data public.citext,
    request_size bigint,
    response_data public.citext,
    response_size bigint,
    response_code public.citext,
    request_language public.citext,
    request_ip public.citext,
    request_origin public.citext,
    client_version public.citext,
    correlation_id public.citext DEFAULT NULLIF(current_setting('correlation.id'::text, true), ''::text),
    instance_id public.citext,
    browser_window_id public.citext,
    client_session_id public.citext,
    deleted boolean DEFAULT false,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now()),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: service_log_service_log_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.service_log_service_log_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: service_log_service_log_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.service_log_service_log_id_seq1 OWNED BY public.service_log.service_log_id;


--
-- Name: sql_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sql_log (
    sql_log_id bigint NOT NULL,
    application_name public.citext DEFAULT ''::public.citext NOT NULL,
    user_name public.citext DEFAULT ''::public.citext NOT NULL,
    start_time timestamp without time zone,
    end_time timestamp without time zone,
    duration bigint,
    command public.citext,
    pid integer,
    instance_id public.citext,
    correlation_id public.citext,
    connection_id public.citext,
    has_rows boolean,
    rows_affected bigint,
    error boolean,
    error_text public.citext,
    stack_trace public.citext,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT timezone('UTC'::text, now())
);


--
-- Name: sql_log_sql_log_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sql_log_sql_log_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sql_log_sql_log_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sql_log_sql_log_id_seq1 OWNED BY public.sql_log.sql_log_id;


--
-- Name: system_user; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."system_user" (
    system_user_id bigint NOT NULL,
    user_name public.citext DEFAULT ''::public.citext NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: system_user_system_user_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.system_user_system_user_id_seq1
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: system_user_system_user_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.system_user_system_user_id_seq1 OWNED BY public."system_user".system_user_id;


--
-- Name: travel_matrix_queue; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.travel_matrix_queue (
    travel_matrix_queue_id integer NOT NULL,
    source_type_id bigint DEFAULT 0 NOT NULL,
    source_type public.citext DEFAULT ''::public.citext NOT NULL,
    source_id bigint DEFAULT 0 NOT NULL,
    dest_type_id bigint DEFAULT 0 NOT NULL,
    dest_type public.citext DEFAULT ''::public.citext NOT NULL,
    dest_id bigint DEFAULT 0 NOT NULL,
    status smallint DEFAULT 0 NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    rs_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rs_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text),
    rm_id public.citext DEFAULT COALESCE(NULLIF(current_setting('application.user'::text, true), ''::text), (SESSION_USER)::text),
    rm_date timestamp without time zone DEFAULT (now() AT TIME ZONE 'UTC'::text)
);


--
-- Name: travel_matrix_queue_travel_matrix_queue_id_seq1; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.travel_matrix_queue_travel_matrix_queue_id_seq1
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: travel_matrix_queue_travel_matrix_queue_id_seq1; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.travel_matrix_queue_travel_matrix_queue_id_seq1 OWNED BY public.travel_matrix_queue.travel_matrix_queue_id;


--
-- Name: ack_queue ack_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ack_queue ALTER COLUMN ack_queue_id SET DEFAULT nextval('public.ack_queue_ack_queue_id_seq1'::regclass);


--
-- Name: amp_work_queue amp_work_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.amp_work_queue ALTER COLUMN amp_work_queue_id SET DEFAULT nextval('public.amp_work_queue_amp_work_queue_id_seq1'::regclass);


--
-- Name: api_user api_user_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_user ALTER COLUMN api_user_id SET DEFAULT nextval('public.api_user_api_user_id_seq1'::regclass);


--
-- Name: application_log application_log_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.application_log ALTER COLUMN application_log_id SET DEFAULT nextval('public.application_log_application_log_id_seq1'::regclass);


--
-- Name: application_setting application_setting_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.application_setting ALTER COLUMN application_setting_id SET DEFAULT nextval('public.application_setting_application_setting_id_seq1'::regclass);


--
-- Name: application_status_log application_status_log_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.application_status_log ALTER COLUMN application_status_log_id SET DEFAULT nextval('public.application_status_log_application_status_log_id_seq1'::regclass);


--
-- Name: async_queue async_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.async_queue ALTER COLUMN async_queue_id SET DEFAULT nextval('public.async_queue_async_queue_id_seq1'::regclass);


--
-- Name: audit_log audit_log_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log ALTER COLUMN audit_log_id SET DEFAULT nextval('public.audit_log_audit_log_id_seq1'::regclass);


--
-- Name: auto_mailer_queue auto_mailer_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auto_mailer_queue ALTER COLUMN auto_mailer_queue_id SET DEFAULT nextval('public.auto_mailer_queue_auto_mailer_queue_id_seq1'::regclass);


--
-- Name: balance_horizon_queue balance_horizon_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.balance_horizon_queue ALTER COLUMN balance_horizon_queue_id SET DEFAULT nextval('public.balance_horizon_queue_balance_horizon_queue_id_seq1'::regclass);


--
-- Name: client_queue client_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_queue ALTER COLUMN client_queue_id SET DEFAULT nextval('public.client_queue_client_queue_id_seq1'::regclass);


--
-- Name: demand_queue demand_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.demand_queue ALTER COLUMN demand_queue_id SET DEFAULT nextval('public.demand_queue_demand_queue_id_seq1'::regclass);


--
-- Name: driver_day_snapshot driver_day_snapshot_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_day_snapshot ALTER COLUMN driver_day_snapshot_id SET DEFAULT nextval('public.driver_day_snapshot_driver_day_snapshot_id_seq1'::regclass);


--
-- Name: email_queue email_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_queue ALTER COLUMN email_queue_id SET DEFAULT nextval('public.email_queue_email_queue_id_seq1'::regclass);


--
-- Name: forecast_queue forecast_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forecast_queue ALTER COLUMN forecast_queue_id SET DEFAULT nextval('public.forecast_queue_forecast_queue_id_seq1'::regclass);


--
-- Name: interface_log interface_log_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.interface_log ALTER COLUMN interface_log_id SET DEFAULT nextval('public.interface_log_interface_log_id_seq1'::regclass);


--
-- Name: merge_queue merge_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.merge_queue ALTER COLUMN merge_queue_id SET DEFAULT nextval('public.merge_queue_merge_queue_id_seq1'::regclass);


--
-- Name: moby_delivery_ticket moby_delivery_ticket_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.moby_delivery_ticket ALTER COLUMN moby_delivery_ticket_id SET DEFAULT nextval('public.moby_delivery_ticket_moby_delivery_ticket_id_seq1'::regclass);


--
-- Name: moby_print_response moby_print_response_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.moby_print_response ALTER COLUMN moby_print_response_id SET DEFAULT nextval('public.moby_print_response_moby_print_response_id_seq1'::regclass);


--
-- Name: moby_queue moby_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.moby_queue ALTER COLUMN moby_queue_id SET DEFAULT nextval('public.moby_queue_moby_queue_id_seq1'::regclass);


--
-- Name: paperwork_request_document paperwork_request_document_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.paperwork_request_document ALTER COLUMN paperwork_request_document_id SET DEFAULT nextval('public.paperwork_request_document_paperwork_request_document_id_seq1'::regclass);


--
-- Name: paperwork_request_queue paperwork_request_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.paperwork_request_queue ALTER COLUMN paperwork_request_queue_id SET DEFAULT nextval('public.paperwork_request_queue_paperwork_request_queue_id_seq1'::regclass);


--
-- Name: planned_trip_snapshot planned_trip_snapshot_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.planned_trip_snapshot ALTER COLUMN planned_trip_snapshot_id SET DEFAULT nextval('public.planned_trip_snapshot_planned_trip_snapshot_id_seq1'::regclass);


--
-- Name: print_queue print_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_queue ALTER COLUMN print_queue_id SET DEFAULT nextval('public.print_queue_print_queue_id_seq1'::regclass);


--
-- Name: saf saf_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saf ALTER COLUMN saf_id SET DEFAULT nextval('public.saf_saf_id_seq1'::regclass);


--
-- Name: service_log service_log_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_log ALTER COLUMN service_log_id SET DEFAULT nextval('public.service_log_service_log_id_seq1'::regclass);


--
-- Name: sql_log sql_log_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sql_log ALTER COLUMN sql_log_id SET DEFAULT nextval('public.sql_log_sql_log_id_seq1'::regclass);


--
-- Name: system_user system_user_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."system_user" ALTER COLUMN system_user_id SET DEFAULT nextval('public.system_user_system_user_id_seq1'::regclass);


--
-- Name: travel_matrix_queue travel_matrix_queue_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.travel_matrix_queue ALTER COLUMN travel_matrix_queue_id SET DEFAULT nextval('public.travel_matrix_queue_travel_matrix_queue_id_seq1'::regclass);


--
-- Name: ack_queue ack_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ack_queue
    ADD CONSTRAINT ack_queue_pkey PRIMARY KEY (ack_queue_id);


--
-- Name: api_user api_user_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.api_user
    ADD CONSTRAINT api_user_pkey PRIMARY KEY (api_user_id);


--
-- Name: application_log application_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.application_log
    ADD CONSTRAINT application_log_pkey PRIMARY KEY (application_log_id);


--
-- Name: application_setting application_setting_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.application_setting
    ADD CONSTRAINT application_setting_pkey PRIMARY KEY (application_setting_id);


--
-- Name: application_status_log application_status_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.application_status_log
    ADD CONSTRAINT application_status_log_pkey PRIMARY KEY (application_status_log_id);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (audit_log_id);


--
-- Name: auto_mailer_queue auto_mailer_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auto_mailer_queue
    ADD CONSTRAINT auto_mailer_queue_pkey PRIMARY KEY (auto_mailer_queue_id);


--
-- Name: balance_horizon_queue balance_horizon_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.balance_horizon_queue
    ADD CONSTRAINT balance_horizon_queue_pkey PRIMARY KEY (balance_horizon_queue_id);


--
-- Name: client_queue client_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.client_queue
    ADD CONSTRAINT client_queue_pkey PRIMARY KEY (client_queue_id);


--
-- Name: demand_queue demand_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.demand_queue
    ADD CONSTRAINT demand_queue_pkey PRIMARY KEY (demand_queue_id);


--
-- Name: driver_day_snapshot driver_day_snapshot_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.driver_day_snapshot
    ADD CONSTRAINT driver_day_snapshot_pkey PRIMARY KEY (driver_day_snapshot_id);


--
-- Name: email_queue email_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.email_queue
    ADD CONSTRAINT email_queue_pkey PRIMARY KEY (email_queue_id);


--
-- Name: forecast_queue forecast_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.forecast_queue
    ADD CONSTRAINT forecast_queue_pkey PRIMARY KEY (forecast_queue_id);


--
-- Name: interface_log interface_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.interface_log
    ADD CONSTRAINT interface_log_pkey PRIMARY KEY (interface_log_id);


--
-- Name: merge_queue merge_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.merge_queue
    ADD CONSTRAINT merge_queue_pkey PRIMARY KEY (merge_queue_id);


--
-- Name: moby_application_setting moby_application_setting_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.moby_application_setting
    ADD CONSTRAINT moby_application_setting_pkey PRIMARY KEY (moby_application_setting_id);


--
-- Name: moby_delivery_ticket moby_delivery_ticket_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.moby_delivery_ticket
    ADD CONSTRAINT moby_delivery_ticket_pkey PRIMARY KEY (moby_delivery_ticket_id);


--
-- Name: moby_field_printers moby_field_printers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.moby_field_printers
    ADD CONSTRAINT moby_field_printers_pkey PRIMARY KEY (moby_field_printers_id);


--
-- Name: moby_log moby_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.moby_log
    ADD CONSTRAINT moby_log_pkey PRIMARY KEY (moby_log_id);


--
-- Name: moby_print_response moby_print_response_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.moby_print_response
    ADD CONSTRAINT moby_print_response_pkey PRIMARY KEY (moby_print_response_id);


--
-- Name: moby_queue moby_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.moby_queue
    ADD CONSTRAINT moby_queue_pkey PRIMARY KEY (moby_queue_id);


--
-- Name: monitor_status_log monitor_status_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.monitor_status_log
    ADD CONSTRAINT monitor_status_log_pkey PRIMARY KEY (monitor_status_log_id);


--
-- Name: paperwork_request_document paperwork_request_document_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.paperwork_request_document
    ADD CONSTRAINT paperwork_request_document_pkey PRIMARY KEY (paperwork_request_document_id);


--
-- Name: paperwork_request_queue paperwork_request_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.paperwork_request_queue
    ADD CONSTRAINT paperwork_request_queue_pkey PRIMARY KEY (paperwork_request_queue_id);


--
-- Name: planned_trip_snapshot planned_trip_snapshot_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.planned_trip_snapshot
    ADD CONSTRAINT planned_trip_snapshot_pkey PRIMARY KEY (planned_trip_snapshot_id);


--
-- Name: print_queue print_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.print_queue
    ADD CONSTRAINT print_queue_pkey PRIMARY KEY (print_queue_id);


--
-- Name: saf saf_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.saf
    ADD CONSTRAINT saf_pkey PRIMARY KEY (saf_id);


--
-- Name: service_log service_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.service_log
    ADD CONSTRAINT service_log_pkey PRIMARY KEY (service_log_id);


--
-- Name: sql_log sql_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sql_log
    ADD CONSTRAINT sql_log_pkey PRIMARY KEY (sql_log_id);


--
-- Name: system_user system_user_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."system_user"
    ADD CONSTRAINT system_user_pkey PRIMARY KEY (system_user_id);


--
-- Name: travel_matrix_queue travel_matrix_queue_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.travel_matrix_queue
    ADD CONSTRAINT travel_matrix_queue_pkey PRIMARY KEY (travel_matrix_queue_id);


--
-- Name: ack_queue_message_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX ack_queue_message_id_index ON public.ack_queue USING btree (message_id);


--
-- Name: amp_work_queue_amp_work_queue_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX amp_work_queue_amp_work_queue_id_index ON public.amp_work_queue USING btree (amp_work_queue_id);


--
-- Name: api_user_api_key_hash_index; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX api_user_api_key_hash_index ON public.api_user USING btree (api_key_hash);


--
-- Name: application_log_application_time_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_log_application_time_index ON public.application_log USING btree (application_name, log_time);


--
-- Name: application_log_correlation_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_log_correlation_index ON public.application_log USING btree (correlation_id);


--
-- Name: application_log_instance_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_log_instance_index ON public.application_log USING btree (instance_id);


--
-- Name: application_log_time_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_log_time_index ON public.application_log USING btree (log_time);


--
-- Name: application_log_user_time_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_log_user_time_index ON public.application_log USING btree (user_name, log_time);


--
-- Name: application_setting_name_group_unit_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_setting_name_group_unit_index ON public.application_setting USING btree (application_name, group_id, unit_id);


--
-- Name: application_status_log_application_heartbeat_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_status_log_application_heartbeat_index ON public.application_status_log USING btree (application_name, heartbeat_time);


--
-- Name: application_status_log_application_start_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_status_log_application_start_index ON public.application_status_log USING btree (application_name, start_time);


--
-- Name: application_status_log_heartbeat_application_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_status_log_heartbeat_application_index ON public.application_status_log USING btree (heartbeat_time, application_name);


--
-- Name: application_status_log_instance_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_status_log_instance_index ON public.application_status_log USING btree (instance_id);


--
-- Name: application_status_log_start_application_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX application_status_log_start_application_index ON public.application_status_log USING btree (start_time, application_name);


--
-- Name: audit_log_application_name_date_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_application_name_date_index ON public.audit_log USING btree (application_name, change_date);


--
-- Name: audit_log_application_user_date_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_application_user_date_index ON public.audit_log USING btree (application_user, change_date);


--
-- Name: audit_log_correlation_date_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_correlation_date_index ON public.audit_log USING btree (correlation_id, change_date);


--
-- Name: audit_log_database_user_date_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_database_user_date_index ON public.audit_log USING btree (database_user, change_date);


--
-- Name: audit_log_date_table_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_date_table_index ON public.audit_log USING btree (change_date, table_name);


--
-- Name: audit_log_table_key_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX audit_log_table_key_index ON public.audit_log USING btree (table_name, row_key);


--
-- Name: balance_horizon_queue_balance_horizon_session_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX balance_horizon_queue_balance_horizon_session_id_index ON public.balance_horizon_queue USING btree (balance_horizon_session_id);


--
-- Name: client_queue_client_request_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX client_queue_client_request_id_index ON public.client_queue USING btree (client_request_id);


--
-- Name: interface_log_correlation_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX interface_log_correlation_index ON public.interface_log USING btree (correlation_id);


--
-- Name: interface_log_instance_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX interface_log_instance_index ON public.interface_log USING btree (instance_id);


--
-- Name: interface_log_key_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX interface_log_key_id_index ON public.interface_log USING btree (key_id);


--
-- Name: interface_log_message_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX interface_log_message_id_index ON public.interface_log USING btree (message_id);


--
-- Name: moby_application_setting_instance_name_name_index; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX moby_application_setting_instance_name_name_index ON public.moby_application_setting USING btree (legacy_instance, app_name, app_setting_name);


--
-- Name: moby_log_device_id_log_entry_time_sequence_num_index; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX moby_log_device_id_log_entry_time_sequence_num_index ON public.moby_log USING btree (device_id, log_entry_time, sequence_num);


--
-- Name: moby_log_rm_date_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX moby_log_rm_date_index ON public.moby_log USING btree (rm_date);


--
-- Name: monitor_status_log_monitor_status_id_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX monitor_status_log_monitor_status_id_index ON public.monitor_status_log USING btree (monitor_status_id);


--
-- Name: service_log_correlation_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX service_log_correlation_index ON public.service_log USING btree (correlation_id);


--
-- Name: service_log_instance_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX service_log_instance_index ON public.service_log USING btree (instance_id);


--
-- Name: service_log_start_user_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX service_log_start_user_index ON public.service_log USING btree (start_time, user_name);


--
-- Name: service_log_user_start_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX service_log_user_start_index ON public.service_log USING btree (user_name, start_time);


--
-- Name: sql_log_application_time_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sql_log_application_time_index ON public.sql_log USING btree (application_name, start_time);


--
-- Name: sql_log_connection_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sql_log_connection_index ON public.sql_log USING btree (connection_id, start_time);


--
-- Name: sql_log_correlation_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sql_log_correlation_index ON public.sql_log USING btree (correlation_id);


--
-- Name: sql_log_instance_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sql_log_instance_index ON public.sql_log USING btree (instance_id, start_time);


--
-- Name: sql_log_time_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sql_log_time_index ON public.sql_log USING btree (start_time);


--
-- Name: sql_log_user_time_index; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sql_log_user_time_index ON public.sql_log USING btree (user_name, start_time);


--
-- Name: system_user_name_index; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX system_user_name_index ON public."system_user" USING btree (user_name);


--
-- Name: tmq_dest_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tmq_dest_id_idx ON public.travel_matrix_queue USING btree (dest_id);


--
-- Name: tmq_segment_1_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tmq_segment_1_idx ON public.travel_matrix_queue USING btree (source_type_id, source_type, dest_type_id, dest_type, dest_id);


--
-- Name: tmq_segment_2_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tmq_segment_2_idx ON public.travel_matrix_queue USING btree (source_type, source_id, dest_type, dest_id);


--
-- Name: tmq_source_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX tmq_source_id_idx ON public.travel_matrix_queue USING btree (source_id);


--
-- Name: async_queue async_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER async_queue_9_recmod BEFORE INSERT OR UPDATE ON public.async_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: ack_queue trigger_ack_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_ack_async_queue AFTER INSERT OR UPDATE ON public.ack_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_ack_async_queue();


--
-- Name: ack_queue trigger_ack_queue_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_ack_queue_7_audit_truncate AFTER TRUNCATE ON public.ack_queue FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: ack_queue trigger_ack_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_ack_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.ack_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: ack_queue trigger_ack_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_ack_queue_9_recmod BEFORE INSERT OR UPDATE ON public.ack_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: amp_work_queue trigger_amp_work_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_amp_work_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.amp_work_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: amp_work_queue trigger_amp_work_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_amp_work_queue_9_recmod BEFORE INSERT OR UPDATE ON public.amp_work_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: api_user trigger_api_user_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_api_user_7_audit_truncate AFTER TRUNCATE ON public.api_user FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: api_user trigger_api_user_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_api_user_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.api_user FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: api_user trigger_api_user_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_api_user_9_recmod BEFORE INSERT OR UPDATE ON public.api_user FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: application_setting trigger_application_setting_6_cache; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_application_setting_6_cache AFTER INSERT OR DELETE OR UPDATE ON public.application_setting FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_cache_control();


--
-- Name: application_setting trigger_application_setting_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_application_setting_7_audit_truncate AFTER TRUNCATE ON public.application_setting FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: application_setting trigger_application_setting_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_application_setting_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.application_setting FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: application_setting trigger_application_setting_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_application_setting_9_recmod BEFORE INSERT OR UPDATE ON public.application_setting FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: auto_mailer_queue trigger_auto_mailer_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_auto_mailer_async_queue AFTER INSERT OR UPDATE ON public.auto_mailer_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_auto_mailer_async_queue();


--
-- Name: auto_mailer_queue trigger_auto_mailer_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_auto_mailer_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.auto_mailer_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: auto_mailer_queue trigger_auto_mailer_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_auto_mailer_queue_9_recmod BEFORE INSERT OR UPDATE ON public.auto_mailer_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: balance_horizon_queue trigger_balance_horizon_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_balance_horizon_queue_9_recmod BEFORE INSERT OR UPDATE ON public.balance_horizon_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: client_queue trigger_client_queue_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_client_queue_7_audit_truncate AFTER TRUNCATE ON public.client_queue FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: client_queue trigger_client_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_client_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.client_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: client_queue trigger_client_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_client_queue_9_recmod BEFORE INSERT OR UPDATE ON public.client_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: client_queue trigger_client_request_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_client_request_async_queue AFTER INSERT OR UPDATE ON public.client_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_client_request_async_queue();


--
-- Name: demand_queue trigger_demand_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_demand_async_queue AFTER INSERT OR UPDATE ON public.demand_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_demand_async_queue();


--
-- Name: demand_queue trigger_demand_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_demand_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.demand_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: demand_queue trigger_demeand_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_demeand_queue_9_recmod BEFORE INSERT OR UPDATE ON public.demand_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: email_queue trigger_email_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_email_async_queue AFTER INSERT OR UPDATE ON public.email_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_email_async_queue();


--
-- Name: email_queue trigger_email_queue_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_email_queue_7_audit_truncate AFTER TRUNCATE ON public.email_queue FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: email_queue trigger_email_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_email_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.email_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: email_queue trigger_email_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_email_queue_9_recmod BEFORE INSERT OR UPDATE ON public.email_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: forecast_queue trigger_forecast_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_forecast_async_queue AFTER INSERT OR UPDATE ON public.forecast_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_forecast_async_queue();


--
-- Name: forecast_queue trigger_forecast_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_forecast_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.forecast_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: forecast_queue trigger_forecast_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_forecast_queue_9_recmod BEFORE INSERT OR UPDATE ON public.forecast_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: merge_queue trigger_merge_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_merge_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.merge_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: merge_queue trigger_merge_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_merge_queue_9_recmod BEFORE INSERT OR UPDATE ON public.merge_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: merge_queue trigger_merge_queue_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_merge_queue_async_queue AFTER INSERT OR UPDATE ON public.merge_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_merge_queue_async_queue();


--
-- Name: moby_application_setting trigger_moby_application_setting_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_application_setting_7_audit_truncate AFTER TRUNCATE ON public.moby_application_setting FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: moby_application_setting trigger_moby_application_setting_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_application_setting_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.moby_application_setting FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: moby_application_setting trigger_moby_application_setting_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_application_setting_9_recmod BEFORE INSERT OR UPDATE ON public.moby_application_setting FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: moby_delivery_ticket trigger_moby_delivery_ticket_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_delivery_ticket_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.moby_delivery_ticket FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: moby_delivery_ticket trigger_moby_delivery_ticket_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_delivery_ticket_9_recmod BEFORE INSERT OR UPDATE ON public.moby_delivery_ticket FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: moby_field_printers trigger_moby_field_printers_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_field_printers_7_audit_truncate AFTER TRUNCATE ON public.moby_field_printers FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: moby_field_printers trigger_moby_field_printers_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_field_printers_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.moby_field_printers FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: moby_field_printers trigger_moby_field_printers_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_field_printers_9_recmod BEFORE INSERT OR UPDATE ON public.moby_field_printers FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: moby_log trigger_moby_log_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_log_7_audit_truncate AFTER TRUNCATE ON public.moby_log FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: moby_log trigger_moby_log_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_log_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.moby_log FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: moby_log trigger_moby_log_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_log_9_recmod BEFORE INSERT OR UPDATE ON public.moby_log FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: moby_print_response trigger_moby_print_response_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_print_response_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.moby_print_response FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: moby_print_response trigger_moby_print_response_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_print_response_9_recmod BEFORE INSERT OR UPDATE ON public.moby_print_response FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: moby_queue trigger_moby_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.moby_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: moby_queue trigger_moby_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_queue_9_recmod BEFORE INSERT OR UPDATE ON public.moby_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: moby_queue trigger_moby_queue_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_moby_queue_async_queue AFTER INSERT OR UPDATE ON public.moby_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_moby_queue_async_queue();


--
-- Name: monitor_status_log trigger_monitor_status_log_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_monitor_status_log_7_audit_truncate AFTER TRUNCATE ON public.monitor_status_log FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: monitor_status_log trigger_monitor_status_log_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_monitor_status_log_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.monitor_status_log FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: monitor_status_log trigger_monitor_status_log_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_monitor_status_log_9_recmod BEFORE INSERT OR UPDATE ON public.monitor_status_log FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: paperwork_request_queue trigger_paperwork_request_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_paperwork_request_async_queue AFTER INSERT OR UPDATE ON public.paperwork_request_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_paperwork_request_async_queue();


--
-- Name: paperwork_request_document trigger_paperwork_request_document_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_paperwork_request_document_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.paperwork_request_document FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: paperwork_request_document trigger_paperwork_request_document_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_paperwork_request_document_9_recmod BEFORE INSERT OR UPDATE ON public.paperwork_request_document FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: paperwork_request_queue trigger_paperwork_request_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_paperwork_request_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.paperwork_request_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: paperwork_request_queue trigger_paperwork_request_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_paperwork_request_queue_9_recmod BEFORE INSERT OR UPDATE ON public.paperwork_request_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: print_queue trigger_print_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_print_async_queue AFTER INSERT OR UPDATE ON public.print_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_print_async_queue();


--
-- Name: print_queue trigger_print_queue_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_print_queue_7_audit_truncate AFTER TRUNCATE ON public.print_queue FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: print_queue trigger_print_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_print_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.print_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: print_queue trigger_print_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_print_queue_9_recmod BEFORE INSERT OR UPDATE ON public.print_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: saf trigger_saf_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_saf_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.saf FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: saf trigger_saf_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_saf_9_recmod BEFORE INSERT OR UPDATE ON public.saf FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: saf trigger_saf_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_saf_async_queue AFTER INSERT OR UPDATE ON public.saf FOR EACH ROW EXECUTE FUNCTION public.trigger_saf_async_queue();


--
-- Name: application_status_log trigger_start_time_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_start_time_9_recmod BEFORE INSERT OR UPDATE ON public.application_status_log FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: service_log trigger_start_time_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_start_time_9_recmod BEFORE INSERT OR UPDATE ON public.service_log FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: audit_log trigger_subscriber_entry_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_subscriber_entry_audit AFTER INSERT OR DELETE OR UPDATE ON public.audit_log FOR EACH ROW EXECUTE FUNCTION public.trigger_global_subscriber_entry();


--
-- Name: system_user trigger_system_user_6_cache; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_system_user_6_cache AFTER INSERT OR DELETE OR UPDATE ON public."system_user" FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_cache_control();


--
-- Name: system_user trigger_system_user_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_system_user_8_audit AFTER INSERT OR DELETE OR UPDATE ON public."system_user" FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: system_user trigger_system_user_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_system_user_9_recmod BEFORE INSERT OR UPDATE ON public."system_user" FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- Name: travel_matrix_queue trigger_travel_matrix_async_queue; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_travel_matrix_async_queue AFTER INSERT OR UPDATE ON public.travel_matrix_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_travel_matrix_async_queue();


--
-- Name: travel_matrix_queue trigger_travel_matrix_queue_7_audit_truncate; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_travel_matrix_queue_7_audit_truncate AFTER TRUNCATE ON public.travel_matrix_queue FOR EACH STATEMENT EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: travel_matrix_queue trigger_travel_matrix_queue_8_audit; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_travel_matrix_queue_8_audit AFTER INSERT OR DELETE OR UPDATE ON public.travel_matrix_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_audit();


--
-- Name: travel_matrix_queue trigger_travel_matrix_queue_9_recmod; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trigger_travel_matrix_queue_9_recmod BEFORE INSERT OR UPDATE ON public.travel_matrix_queue FOR EACH ROW EXECUTE FUNCTION public.trigger_global_recmod();


--
-- PostgreSQL database dump complete
--

COMMIT;
