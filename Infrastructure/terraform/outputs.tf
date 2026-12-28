output "vpc_id" {
  value = aws_vpc.rms.id
}

output "database_endpoint" {
  value = aws_db_instance.rms.address
}

output "database_port" {
  value = aws_db_instance.rms.port
}

output "web_bucket" {
  value = aws_s3_bucket.web.bucket
}

output "api_repository_url" {
  value = aws_ecr_repository.api.repository_url
}

output "frontend_cloudfront_domain" {
  value = aws_cloudfront_distribution.web.domain_name
}

output "frontend_cloudfront_url" {
  value = "https://${aws_cloudfront_distribution.web.domain_name}"
}

output "api_cloudfront_domain" {
  value = length(aws_cloudfront_distribution.api) == 1 ? aws_cloudfront_distribution.api[0].domain_name : null
}

output "api_cloudfront_url" {
  value = length(aws_cloudfront_distribution.api) == 1 ? "https://${aws_cloudfront_distribution.api[0].domain_name}" : null
}
