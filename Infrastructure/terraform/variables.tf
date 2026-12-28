variable "aws_region" {
  type    = string
  default = "ap-southeast-2"
}

variable "environment" {
  type    = string
  default = "dev"
}

variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

variable "database_name" {
  type    = string
  default = "rms"
}

variable "database_username" {
  type      = string
  default   = "rms_app"
  sensitive = true
}

variable "database_password" {
  type      = string
  sensitive = true
}

variable "api_image" {
  type        = string
  description = "Immutable ECR image URI for the API."
}

variable "web_bucket_name" {
  type        = string
  description = "Globally unique bucket name for the web bundle."
}
variable "api_origin_domain" {
  type        = string
  default     = ""
  description = "Temporary public API origin domain, such as an ALB DNS name or ECS public hostname. Leave empty until the API origin is deployed."
}
